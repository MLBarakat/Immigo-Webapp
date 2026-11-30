// eval/recommendation/runner.ts
// F-17 PLAN-REC-01 PR-08b: seeded learner simulation for SC-6.
// The simulator owns only the environment (hidden knowledge, forgetting,
// compliance and availability). Policy decisions come from the real engine via
// computePlan/selectNextItem, or from the still-live legacy selector and 60%
// rule. Nothing here is imported by production callers.
//
// Usage: npm run eval:recommendation

import { computePlan, selectNextItem } from '../../amplify/functions/shared/recommendation';
import { getBank } from '../../amplify/functions/shared/recommendation/bankAdapter';
import { getExamFormat } from '../../amplify/functions/shared/recommendation/examFormats';
import type {
  ExamSelectionState,
  GradedAnswer,
  LearnerProfile,
  LearnerSnapshot,
  MockExam,
  PreviousSnapshot,
  RecommendationEvent,
  RecommendationPlan,
  SelfRatedCivics,
  SessionRecord,
  SimulationMode,
  StageId,
  Urgency,
} from '../../amplify/functions/shared/recommendation/types';
import {
  selectFocusedPracticeQuestion,
  selectFocusedStudyQuestion,
} from '../../amplify/functions/transcript/turn/focus';
import { recommendLearningMode } from '../../amplify/functions/transcript/turn/mode-onboarding';
import {
  selectNextMockExamSelection,
} from '../../amplify/functions/transcript/turn/mock-exam-selector';
import {
  createSeededRandom,
  hashSeed,
  shuffleWithSeed,
} from '../../amplify/functions/transcript/turn/seeded-random';
import type {
  MockExamMasterySnapshot,
  MockExamSelectionInputWithSeed,
} from '../../amplify/functions/transcript/turn/mock-exam-selector';
import { brierScore, clampProbability, median, passProbability, round } from './scorer';
import type {
  EngineEvalCalls,
  EngineEvalMetrics,
  LegacyEvalCalls,
  LegacyEvalMetrics,
  PolicyEvalMetrics,
  RecommendationEvalOptions,
  RecommendationEvalResult,
} from './types';

const DAY_MS = 86_400_000;
const START_MS = Date.UTC(2026, 0, 1);
const COOLDOWN_MS = 72 * 3_600_000;
const KNOWLEDGE_FLOOR = 0.15;
const FORGET_PER_DAY = 0.002;
const COMPLIANCE = 0.8;
const AVAILABILITY = 0.85;
const PRIOR_MEANS: Record<SelfRatedCivics, number> = {
  almost_none: 0.10,
  some: 0.35,
  most: 0.60,
  nearly_all: 0.80,
};
/** Synthetic learning gains preserve the approved ordering Study > Practice > Standard. */
const GAINS: Record<SimulationMode, number> = {
  study: 0.09,
  practice: 0.075,
  standard: 0.07,
};

type PolicyKind = 'engine' | 'baseline';

interface Environment {
  availability: number[];
  compliance: number[];
}

interface LearnerSetup {
  index: number;
  id: string;
  profile: LearnerProfile;
  knowledge: Map<string, number>;
  examSample: string[];
  environment: Environment;
}

interface Dismissal {
  at: number;
  stage: StageId;
  urgency: Urgency;
}

interface PolicyState {
  answers: GradedAnswer[];
  mockExams: MockExam[];
  sessions: SessionRecord[];
  events: RecommendationEvent[];
  previousSnapshot: PreviousSnapshot | null;
  previousMode: SimulationMode | null;
  previousStage: StageId | null;
  previousUrgency: Urgency | null;
  lastMockCompletedAt: number | null;
  dismissals: Map<string, Dismissal>;
  stageRun: number;
  stuckStage: boolean;
  daysToPass: number | null;
  unexplainedFlips: number;
  cooldownReShows: number;
  brierErrors: number[];
}

interface PolicyRun {
  metrics: PolicyEvalMetrics;
  computePlanCalls: number;
  selectNextItemCalls: number;
  legacyModeRuleCalls: number;
  legacySelectionCalls: number;
}

function defaultOptions(overrides: Partial<RecommendationEvalOptions> = {}): RecommendationEvalOptions {
  return {
    learners: overrides.learners ?? 200,
    days: overrides.days ?? 60,
    seed: overrides.seed ?? 'plan-rec-01',
  };
}

function isoAt(timestampMs: number): string {
  return new Date(timestampMs).toISOString();
}

function normalizeOptions(overrides: Partial<RecommendationEvalOptions>): RecommendationEvalOptions {
  const options = defaultOptions(overrides);
  if (options.learners <= 0 || options.days <= 0) {
    throw new Error('Simulation options must have positive learners and days.');
  }
  return options;
}

function profileFor(index: number): LearnerProfile {
  const selfRatings: SelfRatedCivics[] = ['almost_none', 'some', 'most', 'nearly_all'];
  return {
    learningMotivation: 'pass_interview',
    interviewTimeframe: 'one_to_three_months',
    selfRatedCivics: selfRatings[index % selfRatings.length],
    spokenEnglishLevel: 'conversational',
    n400FilingWindow: 'on_or_after_2025_10_20',
    ageResidencyException: 'none',
    learningProfileUpdatedAt: isoAt(START_MS - DAY_MS),
    onboardingStatus: 'completed',
    preferredMode: null,
  };
}

function setupLearner(options: RecommendationEvalOptions, index: number): LearnerSetup {
  const id = `learner-${index}`;
  const profile = profileFor(index);
  const knowledgeRandom = createSeededRandom(`${options.seed}:${id}:knowledge`);
  const environmentRandom = createSeededRandom(`${options.seed}:${id}:environment`);
  const prior = PRIOR_MEANS[profile.selfRatedCivics ?? 'some'];
  const knowledge = new Map<string, number>();
  for (const item of getBank('2020').items) {
    knowledge.set(item.id, clampProbability(prior + (knowledgeRandom() - 0.5) * 0.3));
  }
  const examSample = shuffleWithSeed(
    getBank('2020').items.map((item) => item.id),
    `${options.seed}:${id}:exam`,
  ).slice(0, getExamFormat('2020').questionCount);
  return {
    index,
    id,
    profile,
    knowledge,
    examSample,
    environment: {
      availability: Array.from({ length: options.days }, () => environmentRandom()),
      compliance: Array.from({ length: options.days }, () => environmentRandom()),
    },
  };
}

function newState(): PolicyState {
  return {
    answers: [],
    mockExams: [],
    sessions: [],
    events: [],
    previousSnapshot: null,
    previousMode: null,
    previousStage: null,
    previousUrgency: null,
    lastMockCompletedAt: null,
    dismissals: new Map(),
    stageRun: 0,
    stuckStage: false,
    daysToPass: null,
    unexplainedFlips: 0,
    cooldownReShows: 0,
    brierErrors: [],
  };
}

function buildSnapshot(
  setup: LearnerSetup,
  state: PolicyState,
  day: number,
): LearnerSnapshot {
  const now = START_MS + day * DAY_MS;
  const recentEvents = state.events.filter((event) =>
    Date.parse(event.createdAt) >= now - 7 * DAY_MS && Date.parse(event.createdAt) <= now);
  return {
    userId: setup.id,
    now: isoAt(now),
    accountTimezone: 'UTC',
    profile: setup.profile,
    settings: {
      questionBankTestVersion: '2020',
      settingsUpdatedAt: isoAt(START_MS - DAY_MS),
      includeEnglishSimulation: true,
      locationState: 'CA',
      learningGoal: null,
      weeklyTarget: null,
    },
    gradedAnswers: state.answers,
    mockExams: state.mockExams,
    englishAnswers: [],
    sessions: state.sessions,
    previousSnapshot: state.previousSnapshot,
    recentEvents,
    degradedReasons: [],
  };
}

function primaryMode(plan: RecommendationPlan): SimulationMode {
  return plan.sessionPlan.mode;
}

function accuracyPercent(state: PolicyState): number {
  if (state.answers.length === 0) return 0;
  const correct = state.answers.filter((answer) => answer.verdict === 'correct').length;
  return (correct / state.answers.length) * 100;
}

function buildExamState(
  plan: RecommendationPlan,
  state: PolicyState,
  version: '2020',
): ExamSelectionState {
  const byItem = new Map<string, { attempts: number; correct: number; lastSeenAt: number }>();
  for (const answer of state.answers) {
    const entry = byItem.get(answer.itemId) ?? { attempts: 0, correct: 0, lastSeenAt: 0 };
    entry.attempts += 1;
    if (answer.verdict === 'correct') entry.correct += 1;
    entry.lastSeenAt = Math.max(entry.lastSeenAt, Date.parse(answer.createdAt));
    byItem.set(answer.itemId, entry);
  }
  const mastery: MockExamMasterySnapshot[] = getBank(version).items.map((item) => {
    const entry = byItem.get(item.id) ?? { attempts: 0, correct: 0, lastSeenAt: 0 };
    return {
      itemId: item.id,
      attempts: entry.attempts,
      correctCount: entry.correct,
      lastSeenAt: entry.lastSeenAt,
      mastered: plan.items[item.id]?.status === 'mastered',
    };
  });
  return { askedItemIds: [], mastery, previousMissItemIds: [] };
}

function legacySelection(
  mode: SimulationMode,
  state: PolicyState,
  plan: RecommendationPlan,
  askedIds: string[],
  examState: ExamSelectionState,
  currentItemId: string | null,
  seed: string,
): string | null {
  if (mode === 'standard') {
    const input: MockExamSelectionInputWithSeed = {
      version: '2020',
      askedItemIds: askedIds,
      mastery: examState.mastery,
      previousMissItemIds: examState.previousMissItemIds,
      seed,
    };
    return selectNextMockExamSelection(input)?.item.id ?? null;
  }
  const modeHistory = state.answers
    .filter((answer) => answer.simulationMode === mode)
    .map((answer) => answer.itemId);
  const focus = plan.sessionPlan.focus;
  const categoryIds = focus.all ? [] : focus.categoryIds;
  const selected = mode === 'practice'
    ? selectFocusedPracticeQuestion('2020', categoryIds, modeHistory, currentItemId, { seed })
    : selectFocusedStudyQuestion('2020', categoryIds, modeHistory, currentItemId);
  return selected.item.id;
}

function truePassProbability(setup: LearnerSetup): number {
  const probabilities = setup.examSample.map((id) => setup.knowledge.get(id) ?? 0.02);
  return passProbability(probabilities, getExamFormat('2020').passMark);
}

function wasExplained(
  state: PolicyState,
  plan: RecommendationPlan,
  snapshot: LearnerSnapshot,
  now: number,
): boolean {
  const previous = state.previousSnapshot;
  const stageChanged = previous !== null && previous.stage !== plan.stage.id;
  const urgencyEscalated = plan.pacing.urgency === 'behind' || plan.pacing.urgency === 'final_week';
  const mockCompleted = previous !== null && state.lastMockCompletedAt !== null
    && state.lastMockCompletedAt > Date.parse(previous.createdAt);
  const overridden = snapshot.recentEvents.some((event) =>
    event.event === 'overridden' && now - Date.parse(event.createdAt) <= 3 * DAY_MS);
  const chosenDifferent = state.sessions.some((session) =>
    now - Date.parse(session.startedAt) <= 3 * DAY_MS
    && session.currentMode !== null
    && session.currentMode !== state.previousMode);
  return stageChanged || urgencyEscalated || mockCompleted || overridden || chosenDifferent;
}

function simulatePolicy(
  policy: PolicyKind,
  options: RecommendationEvalOptions,
  setup: LearnerSetup,
): PolicyRun {
  const state = newState();
  const calls = {
    computePlan: 0,
    selectNextItem: 0,
    legacyModeRule: 0,
    legacySelection: 0,
  };
  let finalTruePass = 0;

  for (let day = 0; day < options.days; day += 1) {
    const now = START_MS + day * DAY_MS;
    for (const [itemId, value] of setup.knowledge) {
      setup.knowledge.set(itemId, KNOWLEDGE_FLOOR + (value - KNOWLEDGE_FLOOR) * (1 - FORGET_PER_DAY));
    }
    const snapshot = buildSnapshot(setup, state, day);
    const plan = computePlan(snapshot);
    calls.computePlan += 1;
    const currentTruePass = truePassProbability(setup);
    finalTruePass = currentTruePass;
    if (state.daysToPass === null && currentTruePass >= 0.9) state.daysToPass = day + 1;
    if (policy === 'engine') {
      const readiness = plan.readiness.probability ?? 0;
      state.brierErrors.push((readiness - currentTruePass) ** 2);
    }

    const mode = policy === 'engine'
      ? primaryMode(plan)
      : recommendLearningMode(accuracyPercent(state));
    if (policy === 'baseline') calls.legacyModeRule += 1;
    const actionId = policy === 'engine'
      ? plan.primary.id
      : `start_mode:${mode}:all`;
    const urgency = plan.pacing.urgency;

    const dismissal = state.dismissals.get(actionId);
    const cooldownActive = dismissal !== undefined
      && now - dismissal.at <= COOLDOWN_MS
      && dismissal.stage === plan.stage.id
      && urgency !== 'behind'
      && urgency !== 'final_week'
      && (state.lastMockCompletedAt === null
        || (state.previousSnapshot !== null
          && state.lastMockCompletedAt <= Date.parse(state.previousSnapshot.createdAt)));
    if (cooldownActive) state.cooldownReShows += 1;

    if (state.previousMode !== null && mode !== state.previousMode
      && !wasExplained(state, plan, snapshot, now)) {
      state.unexplainedFlips += 1;
    }

    if (plan.stage.id === state.previousStage) state.stageRun += 1;
    else state.stageRun = 1;
    if (state.stageRun > 21 && urgency !== 'relaxed' && urgency !== 'unknown') {
      state.stuckStage = true;
    }

    state.events.push({
      actionId,
      actionType: plan.primary.type,
      event: 'shown',
      surface: 'simulation',
      createdAt: isoAt(now),
      snapshotId: null,
    });

    if (setup.environment.availability[day] > AVAILABILITY) {
      state.previousSnapshot = {
        stage: plan.stage.id,
        createdAt: isoAt(now),
        primaryMode: mode,
        readiness: policy === 'engine' ? plan.readiness.probability : null,
      };
      state.previousMode = mode;
      state.previousStage = plan.stage.id;
      state.previousUrgency = urgency;
      continue;
    }

    const followed = setup.environment.compliance[day] < COMPLIANCE;
    const sessionMode: SimulationMode = followed ? mode : 'study';
    if (!followed) {
      state.events.push({
        actionId,
        actionType: plan.primary.type,
        event: 'overridden',
        surface: 'simulation',
        createdAt: isoAt(now),
        snapshotId: null,
      });
    }

    const questionCount = Math.max(1, plan.sessionPlan.questionCount);
    const askedIds: string[] = [];
    const examState = buildExamState(plan, state, '2020');
    const previousMissItemIds = examState.previousMissItemIds;
    let correctCount = 0;
    let incorrectCount = 0;
    let currentItemId: string | null = null;

    for (let question = 0; question < questionCount; question += 1) {
      let itemId: string | null;
      if (policy === 'engine') {
        const selected = selectNextItem({
          plan,
          mode: sessionMode,
          focus: plan.sessionPlan.focus,
          askedThisSessionIds: sessionMode === 'standard' ? askedIds : modeHistoryFor(state, sessionMode),
          currentItemId,
          seed: `${setup.id}:${day}:${sessionMode}`,
          examState,
        });
        calls.selectNextItem += 1;
        itemId = selected?.itemId ?? null;
      } else {
        calls.legacySelection += 1;
        itemId = legacySelection(
          sessionMode,
          state,
          plan,
          askedIds,
          examState,
          currentItemId,
          `${setup.id}:${day}:${sessionMode}`,
        );
      }
      if (itemId === null) break;

      const exposure = state.answers.filter((answer) => answer.itemId === itemId).length + 1;
      const draw = hashSeed(`${options.seed}:${setup.id}:${itemId}:${exposure}`) / 0xffffffff;
      const knowledge = setup.knowledge.get(itemId) ?? 0.02;
      const answerCorrect = draw < knowledge;
      const gain = GAINS[sessionMode];
      setup.knowledge.set(itemId, clampProbability(
        knowledge + (answerCorrect ? gain : gain * 0.25)));
      if (answerCorrect) correctCount += 1;
      else {
        incorrectCount += 1;
        if (sessionMode === 'standard') previousMissItemIds.push(itemId);
      }

      state.answers.push({
        itemId,
        createdAt: isoAt(now + (question + 1) * 60_000),
        verdict: answerCorrect ? 'correct' : 'incorrect',
        simulationMode: sessionMode,
        testVersion: '2020',
        usedHint: false,
        attemptNumber: exposure,
        inputMethod: 'typed',
        reasked: false,
        sessionId: `${setup.id}:${day}`,
      });
      askedIds.push(itemId);
      currentItemId = itemId;
    }

    if (sessionMode === 'standard' && askedIds.length >= plan.examFormat.questionsAsked) {
      const completedAt = now + (askedIds.length + 1) * 60_000;
      state.mockExams.push({
        id: `exam:${setup.id}:${day}`,
        status: 'completed',
        correctCount,
        incorrectCount,
        questionIds: askedIds,
        currentIndex: askedIds.length,
        includeEnglishSimulation: true,
        readingPassed: null,
        writingPassed: null,
        reviewDecision: null,
        completedAt: isoAt(completedAt),
        createdAt: isoAt(now),
      });
      state.lastMockCompletedAt = completedAt;
    }

    state.sessions.push({
      id: `session:${setup.id}:${day}`,
      localDate: isoAt(now).slice(0, 10),
      currentMode: sessionMode,
      startedAt: isoAt(now),
      endedAt: isoAt(now + (askedIds.length + 1) * 60_000),
    });

    if (day % 10 === 9 && plan.primary.dismissible) {
      state.dismissals.set(actionId, { at: now, stage: plan.stage.id, urgency });
      state.events.push({
        actionId,
        actionType: plan.primary.type,
        event: 'dismissed',
        surface: 'simulation',
        createdAt: isoAt(now),
        snapshotId: null,
      });
    }

    state.previousSnapshot = {
      stage: plan.stage.id,
      createdAt: isoAt(now),
      primaryMode: mode,
      readiness: policy === 'engine' ? plan.readiness.probability : null,
    };
    state.previousMode = mode;
    state.previousStage = plan.stage.id;
    state.previousUrgency = urgency;
  }

  if (state.daysToPass === null) {
    state.daysToPass = finalTruePass >= 0.9 ? options.days : options.days + 1;
  }

  return {
    metrics: {
      medianDaysToPass: state.daysToPass,
      daysToPass: [state.daysToPass],
      unexplainedFlipsPer7Days: state.unexplainedFlips / (options.days / 7),
      cooldownReShows: state.cooldownReShows,
      readinessBrier: policy === 'engine' ? brierScore(state.brierErrors) : null,
      stuckStageShare: state.stuckStage ? 1 : 0,
    },
    computePlanCalls: calls.computePlan,
    selectNextItemCalls: calls.selectNextItem,
    legacyModeRuleCalls: calls.legacyModeRule,
    legacySelectionCalls: calls.legacySelection,
  };
}

function modeHistoryFor(state: PolicyState, mode: SimulationMode): string[] {
  return state.answers
    .filter((answer) => answer.simulationMode === mode)
    .map((answer) => answer.itemId);
}

function aggregateMetrics(runs: readonly PolicyRun[], policy: PolicyKind): PolicyEvalMetrics {
  return {
    medianDaysToPass: median(runs.map((run) => run.metrics.medianDaysToPass)),
    daysToPass: runs.flatMap((run) => run.metrics.daysToPass),
    unexplainedFlipsPer7Days: runs.reduce(
      (total, run) => total + run.metrics.unexplainedFlipsPer7Days,
      0,
    ) / runs.length,
    cooldownReShows: runs.reduce((total, run) => total + run.metrics.cooldownReShows, 0),
    readinessBrier: policy === 'engine'
      ? brierScore(runs.flatMap((run) => run.metrics.readinessBrier === null
        ? []
        : [run.metrics.readinessBrier]))
      : null,
    stuckStageShare: runs.reduce((total, run) => total + run.metrics.stuckStageShare, 0) / runs.length,
  };
}

function aggregateCalls(
  engineRuns: readonly PolicyRun[],
  baselineRuns: readonly PolicyRun[],
): {
  engine: EngineEvalCalls;
  legacy: LegacyEvalCalls;
} {
  return {
    engine: {
      computePlan: engineRuns.reduce((total, run) => total + run.computePlanCalls, 0),
      selectNextItem: engineRuns.reduce((total, run) => total + run.selectNextItemCalls, 0),
    },
    legacy: {
      legacyModeRule: baselineRuns.reduce((total, run) => total + run.legacyModeRuleCalls, 0),
      legacySelection: baselineRuns.reduce((total, run) => total + run.legacySelectionCalls, 0),
    },
  };
}

export function runRecommendationEval(
  overrides: Partial<RecommendationEvalOptions> = {},
): RecommendationEvalResult {
  const options = normalizeOptions(overrides);
  const engineRuns: PolicyRun[] = [];
  const baselineRuns: PolicyRun[] = [];

  for (let index = 0; index < options.learners; index += 1) {
    // Each policy gets its own mutable hidden-knowledge map. Both setups are
    // generated from the same seed, so neither policy inherits the other's
    // learning gains.
    engineRuns.push(simulatePolicy('engine', options, setupLearner(options, index)));
    baselineRuns.push(simulatePolicy('baseline', options, setupLearner(options, index)));
  }

  const engineMetrics = aggregateMetrics(engineRuns, 'engine');
  const baselineMetrics = aggregateMetrics(baselineRuns, 'baseline');
  const calls = aggregateCalls(engineRuns, baselineRuns);
  const medianDeltaDays = engineMetrics.medianDaysToPass - baselineMetrics.medianDaysToPass;
  const reasons: string[] = [];
  if (medianDeltaDays > 0) {
    reasons.push(`engine median days to pass is ${round(medianDeltaDays)} days slower than baseline`);
  }
  if (engineMetrics.unexplainedFlipsPer7Days > 1) {
    reasons.push(`unexplained flips are ${round(engineMetrics.unexplainedFlipsPer7Days)} per 7 days`);
  }
  if (engineMetrics.cooldownReShows > 0) {
    reasons.push(`${engineMetrics.cooldownReShows} actions re-shown inside the cooldown`);
  }

  const engine: EngineEvalMetrics = {
    ...engineMetrics,
    readinessBrier: engineMetrics.readinessBrier ?? 0,
    calls: calls.engine,
  };
  const baseline: LegacyEvalMetrics = {
    ...baselineMetrics,
    readinessBrier: null,
    calls: calls.legacy,
  };

  return {
    options,
    engine,
    baseline,
    sc6: {
      passed: reasons.length === 0,
      medianDeltaDays,
      reasons,
    },
  };
}

function main(): void {
  const result = runRecommendationEval();
  console.log('PLAN-REC-01 recommendation simulation');
  console.log(`Learners: ${result.options.learners}, days: ${result.options.days}`);
  console.log(`Engine median days to pass:   ${round(result.engine.medianDaysToPass)}`);
  console.log(`Baseline median days to pass: ${round(result.baseline.medianDaysToPass)}`);
  console.log(`Median delta:                 ${round(result.sc6.medianDeltaDays)} days`);
  console.log(`Engine flips per 7 days:      ${round(result.engine.unexplainedFlipsPer7Days)}`);
  console.log(`Engine cooldown re-shows:     ${result.engine.cooldownReShows}`);
  console.log(`Engine readiness Brier:       ${round(result.engine.readinessBrier, 4)}`);
  console.log(`Stuck-stage share (engine):   ${round(result.engine.stuckStageShare, 4)}`);
  console.log(`SC-6:                         ${result.sc6.passed ? 'PASS' : 'FAIL'}`);
  if (!result.sc6.passed) {
    for (const reason of result.sc6.reasons) console.error(` - ${reason}`);
    process.exitCode = 1;
  }
}

if (process.argv[1]?.includes('runner.ts')) main();
