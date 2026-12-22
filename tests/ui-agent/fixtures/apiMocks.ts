// Phase 1 engine-driven API mocks.
// The real pure engine modules compute the expectation over the same persona
// rows that the UI reads, so expected values are not typed by hand (Plan §3.5).
// The engine runs in a tsx child process because its modules import JSON
// without ESM import attributes, which Playwright's loader rejects.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import type { Page, Route } from '@playwright/test';
import type { RecommendationPlan } from '../../../amplify/functions/shared/recommendation/types';
import { FROZEN_NOW_ISO, getAdminClient } from '../seed/seedPersona';

export type Row = Record<string, unknown>;

export interface SetPlanExpectation {
  size: number;
  kind: 'core' | 'bonus';
  estMinutes: number;
  reasons: string[];
  finishFirst?: boolean;
}

export interface EngineExpectation {
  plan: RecommendationPlan;
  snapshotId: string;
  practiceSetPlan: SetPlanExpectation | null;
  studySetPlan: SetPlanExpectation | null;
  practiceAnsweredToday: number;
  practiceDailyTarget: number;
  comeBack: { at: string; count: number } | null;
}

function requestObject(route: Route): Row {
  try {
    const body: unknown = route.request().postDataJSON();
    return typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Row) : {};
  } catch {
    return {};
  }
}

/**
 * Runs the real engine CLI over this user's rows and parses its evidence.
 */
export function computeEngineExpectation(userId: string): EngineExpectation {
  const cli = path.resolve(process.cwd(), 'node_modules/tsx/dist/cli.mjs');
  const script = path.resolve(process.cwd(), 'tests/ui-agent/seed/engineExpectationCli.ts');
  const output = execFileSync(process.execPath, [cli, script, userId], {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
  const marker = '__UI_EXPECTATION__';
  const line = output.split(/\r?\n/).find((entry) => entry.startsWith(marker));
  if (!line) throw new Error('Engine expectation CLI returned no result');
  return JSON.parse(line.slice(marker.length)) as EngineExpectation;
}

interface SeededExamReview {
  examId: string;
  scorecard: Row;
  questionOutcomes: Row[];
}

interface InProgressExamRow {
  id: string;
  test_version: string;
  current_index: number;
  correct_count: number;
  incorrect_count: number;
  question_ids: unknown;
  include_english_simulation?: boolean;
  english_stage?: string;
}

function examQuestionTotal(exam: InProgressExamRow, fallback: number): number {
  if (Array.isArray(exam.question_ids) && exam.question_ids.length > 0) {
    return exam.question_ids.length;
  }
  return fallback;
}

async function loadInProgressExam(userId: string): Promise<InProgressExamRow | null> {
  const db = getAdminClient();
  const { data, error } = await db
    .from('mock_exams')
    .select('id,test_version,current_index,correct_count,incorrect_count,question_ids,include_english_simulation,english_stage')
    .eq('user_id', userId)
    .eq('status', 'in_progress')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`loadInProgressExam: ${error.message}`);
  return data ? (data as InProgressExamRow) : null;
}

async function loadExamReview(userId: string): Promise<SeededExamReview | null> {
  const db = getAdminClient();
  const { data: exams, error } = await db
    .from('mock_exams')
    .select('id,test_version,include_english_simulation,correct_count,incorrect_count,reading_passed,writing_passed,current_index')
    .eq('user_id', userId)
    .eq('status', 'completed')
    .order('completed_at', { ascending: false })
    .limit(1);
  if (error || !exams || exams.length === 0) return null;
  const exam = exams[0] as Row;
  const { data: answers } = await db
    .from('mock_exam_answers')
    .select('item_id,verdict')
    .eq('exam_id', String(exam.id))
    .order('created_at', { ascending: true });
  const rows = (answers ?? []) as Row[];
  const correct = Number(exam.correct_count ?? 0);
  const incorrect = Number(exam.incorrect_count ?? 0);
  const total = correct + incorrect;
  return {
    examId: String(exam.id),
    scorecard: {
      testVersion: String(exam.test_version ?? '2020'),
      civics: {
        correct,
        incorrect,
        total,
        accuracyPercent: total > 0 ? Math.round((correct / total) * 100) : 0,
        passAt: 12,
        thresholdReached: correct >= 12,
      },
      english: {
        included: exam.include_english_simulation === true,
        readingPassed: exam.reading_passed ?? null,
        writingPassed: exam.writing_passed ?? null,
      },
    },
    questionOutcomes: rows.map((row) => ({
      question: `Question ${String(row.item_id)}`,
      verdict: row.verdict === 'partial' ? 'partial' : row.verdict === 'correct' ? 'correct' : 'incorrect',
      acceptableAnswers: [],
    })),
  };
}

export interface EngineMockController {
  expectation: EngineExpectation;
  requests: { recommendations: Row[]; transcript: Row[] };
  practice: { answers: number; setSize: number; activityId: string | null; mode: 'practice' | 'study' };
  interview: {
    examId: string | null;
    answers: number;
    total: number;
    startIndex: number;
    includeEnglish: boolean;
    englishStage: 'none' | 'reading' | 'writing' | 'complete';
  };
  examReview: SeededExamReview | null;
  /** The frozen practice set the mock serves for this persona (from the engine). */
  expectedSetPlan: SetPlanExpectation | null;
  /** The frozen study set the mock serves for this persona (from the engine). */
  expectedStudySetPlan: SetPlanExpectation | null;
  /** Optional delay before a /transcript response, for status-state checks. */
  transcriptDelayMs: number;
  /** Force the recommendation plan into its degraded shape (LFT-03). */
  forceDegraded: boolean;
  /** Serve `modeGoalPending` on the next Practice/Study transition (CTR-02). */
  focusGate: boolean;
  /** Re-run the real engine over the current rows (e.g. after a settings change). */
  refreshExpectation: () => EngineExpectation;
}

function summaryOptions(plan: SetPlanExpectation | null): Row[] {
  if (!plan) return [];
  if (plan.kind === 'bonus') {
    const bonus = {
      id: 'bonus',
      kind: 'bonus',
      size: plan.size,
      estMinutes: plan.estMinutes,
      recommended: !plan.finishFirst,
    };
    if (plan.finishFirst) {
      return [
        { id: 'finish', kind: 'finish', recommended: true },
        bonus,
      ];
    }
    return [
      bonus,
      { id: 'finish', kind: 'finish', recommended: false },
    ];
  }
  return [
    { id: 'next-set', kind: 'next_set', size: plan.size, estMinutes: plan.estMinutes, recommended: true },
    { id: 'finish', kind: 'finish', recommended: false },
  ];
}

function turnPayload(overrides: Row = {}): Row {
  return {
    responseText: 'Here is the next question.',
    audioData: '',
    verdict: null,
    verdictSegmentIndex: null,
    needsConfirmation: false,
    nextItemId: 'q-001',
    nextQuestion: null,
    assistantSegments: [],
    examRunId: null,
    examCompleted: false,
    examReport: null,
    examReviewId: null,
    examStage: 'none',
    modeGoalPending: false,
    modeReadyPending: false,
    ...overrides,
  };
}

export async function installEngineMocks(
  page: Page,
  options: { userId: string },
): Promise<EngineMockController> {
  const { userId } = options;
  const expectation = computeEngineExpectation(userId);
  const examReview = await loadExamReview(userId);
  const inProgressExam = await loadInProgressExam(userId);
  const setPlan = expectation.practiceSetPlan;
  const studyPlan = expectation.studySetPlan ?? setPlan;
  const planExamQuestions = (): number => {
    const raw = controller.expectation.plan.examFormat.questionsAsked;
    return typeof raw === 'number' && raw > 0 ? raw : 20;
  };
  const initialInterviewTotal = inProgressExam
    ? examQuestionTotal(inProgressExam, expectation.plan.examFormat.questionsAsked)
    : expectation.plan.examFormat.questionsAsked;
  const refreshExpectation = (): EngineExpectation => {
    const next = computeEngineExpectation(userId);
    controller.expectation = next;
    controller.expectedSetPlan = next.practiceSetPlan;
    controller.expectedStudySetPlan = next.studySetPlan ?? next.practiceSetPlan;
    const activePlan = controller.practice.mode === 'study'
      ? controller.expectedStudySetPlan
      : controller.expectedSetPlan;
    if (activePlan) controller.practice.setSize = activePlan.size;
    return next;
  };
  const controller: EngineMockController = {
    expectation,
    requests: { recommendations: [], transcript: [] },
    practice: {
      answers: 0,
      setSize: setPlan?.size ?? 5,
      activityId: null,
      mode: expectation.plan.sessionPlan.mode === 'study' ? 'study' : 'practice',
    },
    interview: {
      examId: inProgressExam?.id ?? examReview?.examId ?? null,
      answers: 0,
      total: initialInterviewTotal,
      startIndex: 0,
      includeEnglish: inProgressExam?.include_english_simulation === true,
      englishStage: inProgressExam?.english_stage === 'reading'
        || inProgressExam?.english_stage === 'writing'
        || inProgressExam?.english_stage === 'complete'
        ? inProgressExam.english_stage
        : 'none',
    },
    examReview,
    expectedSetPlan: setPlan,
    expectedStudySetPlan: studyPlan,
    transcriptDelayMs: 0,
    forceDegraded: false,
    focusGate: false,
    refreshExpectation,
  };
  const preferredPracticeMode = (): 'practice' | 'study' => (
    controller.expectation.plan.sessionPlan.mode === 'study' ? 'study' : 'practice'
  );
  const fallbackExamId = '11111111-1111-4111-8111-111111111111';
  const db = getAdminClient();
  const nowIso = () => new Date().toISOString();
  // Mirrors sessions.current_goal after a successful focus submission. The
  // real server persists it; the mock keeps the same gate per browser context.
  let storedFocus = false;
  const hasStoredFocus = async (): Promise<boolean> => {
    if (storedFocus) return true;
    const { data, error } = await db
      .from('user_settings')
      .select('learning_goal')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw new Error(`loadStoredFocus: ${error.message}`);
    const goal = data && typeof data === 'object' ? (data as Row).learning_goal : null;
    return typeof goal === 'string' && goal.trim().length > 0;
  };

  const startExamRow = async (body: Row): Promise<string> => {
    const examId = crypto.randomUUID();
    const total = planExamQuestions();
    const abandon = await db
      .from('mock_exams')
      .update({ status: 'abandoned', completed_at: null, updated_at: nowIso() } as never)
      .eq('user_id', userId)
      .eq('status', 'in_progress');
    if (abandon.error) throw new Error(`abandon in-progress exam: ${abandon.error.message}`);
    const row = {
      id: examId,
      user_id: userId,
      session_id: null,
      test_version: body.testVersion === '2008' ? '2008' : '2020',
      include_english_simulation: body.includeEnglishSimulation === true,
      status: 'in_progress',
      question_ids: Array.from({ length: total }, (_, index) => `ui-q-${String(index + 1).padStart(3, '0')}`),
      current_index: 0,
      correct_count: 0,
      incorrect_count: 0,
      report_markdown: null,
      english_stage: 'none',
      reading_prompt_ids: [],
      writing_prompt_ids: [],
      reading_passed: null,
      writing_passed: null,
      interview_language: 'en-US',
      created_at: nowIso(),
      updated_at: nowIso(),
      completed_at: null,
      duration_seconds: null,
    };
    const inserted = await db.from('mock_exams').insert(row as never);
    if (inserted.error) throw new Error(`start mock exam: ${inserted.error.message}`);
    return examId;
  };

  const applyMode = (rawMode: unknown): 'practice' | 'study' | 'standard' => {
    if (rawMode === 'study') {
      if (controller.practice.mode !== 'study') controller.practice.answers = 0;
      controller.practice.mode = 'study';
      controller.practice.setSize = controller.expectedStudySetPlan?.size ?? controller.practice.setSize;
      return 'study';
    }
    if (rawMode === 'standard') return 'standard';
    if (controller.practice.mode !== 'practice') controller.practice.answers = 0;
    controller.practice.mode = 'practice';
    controller.practice.setSize = controller.expectedSetPlan?.size ?? controller.practice.setSize;
    return 'practice';
  };

  const beginActivity = (rawMode: unknown, activityId: unknown): void => {
    const mode = applyMode(rawMode);
    if (mode === 'standard') return;
    const nextId = typeof activityId === 'string' ? activityId : null;
    if (nextId && controller.practice.activityId !== nextId) {
      controller.practice.answers = 0;
      controller.practice.activityId = nextId;
    }
  };

  const startStandardExam = async (body: Row, action: string): Promise<string> => {
    let examId: string;
    if (action === 'resume') {
      const liveExam = await loadInProgressExam(userId);
      if (liveExam) {
        examId = liveExam.id;
        controller.interview.startIndex = Number(liveExam.current_index ?? 0);
        controller.interview.total = examQuestionTotal(liveExam, planExamQuestions());
        controller.interview.includeEnglish = liveExam.include_english_simulation === true;
        controller.interview.englishStage = liveExam.english_stage === 'reading' || liveExam.english_stage === 'writing' || liveExam.english_stage === 'complete'
          ? liveExam.english_stage
          : 'none';
      } else {
        examId = await startExamRow(body);
        controller.interview.startIndex = 0;
        controller.interview.total = planExamQuestions();
        controller.interview.includeEnglish = body.includeEnglishSimulation === true;
        controller.interview.englishStage = 'none';
      }
    } else {
      examId = await startExamRow(body);
      controller.interview.startIndex = 0;
      controller.interview.total = planExamQuestions();
      controller.interview.includeEnglish = body.includeEnglishSimulation === true;
      controller.interview.englishStage = 'none';
    }
    controller.interview.answers = 0;
    controller.interview.examId = examId;
    return examId;
  };

  let bonusActive = false;
  await page.route('**/recommendations', async (route) => {
    const body = requestObject(route);
    controller.requests.recommendations.push(body);
    if (body.action === 'event' && body.event === 'accepted') bonusActive = false;
    if (body.action === 'event') {
      await route.fulfill({ status: 200, json: { recorded: true } });
      return;
    }
    if (body.action === 'history') {
      await route.fulfill({ status: 200, json: { points: [] } });
      return;
    }
    await route.fulfill({
      status: 200,
      json: {
        engineMode: 'on',
        snapshotId: controller.expectation.snapshotId,
        plan: controller.forceDegraded
          ? { ...controller.expectation.plan, degraded: true }
          : controller.expectation.plan,
        ...(controller.expectedSetPlan ? { nextSet: controller.expectedSetPlan } : {}),
        todayProgress: {
          answeredToday: controller.expectation.practiceAnsweredToday,
          budget: controller.expectation.practiceDailyTarget,
        },
        ...(controller.expectation.comeBack ? { comeBack: controller.expectation.comeBack } : {}),
      },
    });
  });

  await page.route('**/transcript', async (route) => {
    const body = requestObject(route);
    controller.requests.transcript.push(body);
    if (controller.transcriptDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, controller.transcriptDelayMs));
    }

    if (body.welcomeBanner === true) {
      await route.fulfill({ status: 200, json: { responseText: 'A short daily note.', isNewUser: false } });
      return;
    }

    if (body.activitySummary === true) {
      const activityId = typeof body.activityId === 'string' ? body.activityId : 'ui-activity';
      const mode = controller.practice.mode;
      const activePlan = mode === 'study' ? controller.expectedStudySetPlan : controller.expectedSetPlan;
      const answered = controller.practice.activityId === activityId ? controller.practice.answers : 0;
      const correct = answered;
      const summaryPlan = bonusActive || activePlan?.kind === 'bonus'
        ? (activePlan ?? { size: controller.practice.setSize, kind: 'bonus' as const, estMinutes: 3, reasons: ['bonus'] })
        : activePlan;
      await route.fulfill({
        status: 200,
        json: {
          activityId,
          mode,
          outcome: 'completed',
          answered,
          correct,
          partial: 0,
          incorrect: 0,
          firstTry: { eligible: answered, clean: answered },
          focusAreas: [],
          dueCount: null,
          questionsStudied: mode === 'study' ? answered : null,
          position: null,
          durationMinutes: 3,
          interrupted: false,
          completed: true,
          recommendation: null,
          setPlan: summaryPlan
            ? { size: summaryPlan.size, kind: summaryPlan.kind, estMinutes: summaryPlan.estMinutes, reasons: summaryPlan.reasons }
            : null,
          options: summaryOptions(summaryPlan),
          todayProgress: {
            answeredToday: controller.expectation.practiceAnsweredToday + answered,
            budget: controller.expectation.practiceDailyTarget,
          },
          comeBack: controller.expectation.comeBack,
          tomorrow: { due: 3, newItems: 2 },
        },
      });
      return;
    }

    if (body.examReview === true) {
      const liveExamId = controller.interview.examId ?? fallbackExamId;
      const liveTotal = controller.interview.total;
      const liveCorrect = Math.min(liveTotal, controller.interview.startIndex + controller.interview.answers);
      const recommendedMode = preferredPracticeMode();
      const review = controller.examReview ?? {
        examId: liveExamId,
        scorecard: {
          testVersion: '2020',
          civics: {
            correct: liveCorrect,
            incorrect: Math.max(0, liveTotal - liveCorrect),
            total: liveTotal,
            accuracyPercent: liveTotal > 0 ? Math.round((liveCorrect / liveTotal) * 100) : 0,
            passAt: 12,
            thresholdReached: liveCorrect >= 12,
          },
          english: {
            included: controller.interview.includeEnglish,
            readingPassed: null,
            writingPassed: null,
          },
        },
        questionOutcomes: [],
      };
      await route.fulfill({
        status: 200,
        json: {
          report: 'Interview report summary.',
          feedback: {
            summary: 'A concise interview summary.',
            strengths: ['Strong recall'],
            suggestions: ['Review the Bill of Rights'],
            recommendedMode,
            recommendationReason: 'Practice will reinforce the weaker areas.',
            recommendedChoice: recommendedMode,
          },
          scorecard: review.scorecard,
          questionOutcomes: review.questionOutcomes,
          suggestedFocus: [{ id: 'rights-and-responsibilities', label: 'Rights and Responsibilities' }],
        },
      });
      return;
    }

    if (body.sessionStart === true) {
      const mode = applyMode(typeof body.simulationMode === 'string' ? body.simulationMode : 'practice');
      beginActivity(mode, body.activityId);
      if (mode === 'standard') {
        const action = typeof body.examAction === 'string' ? body.examAction : '';
        const examId = await startStandardExam(body, action);
        await route.fulfill({
          status: 200,
          json: turnPayload({
            responseText: 'Your interview is ready.',
            examRunId: examId,
            nextItemId: controller.interview.startIndex > 0 ? `q-${String(controller.interview.startIndex + 1).padStart(3, '0')}` : 'q-001',
          }),
        });
        return;
      }
      controller.practice.answers = 0;
      if (typeof body.activityId === 'string') controller.practice.activityId = body.activityId;
      const modeGoalPending = !(await hasStoredFocus());
      await route.fulfill({
        status: 200,
        json: turnPayload({
          responseText: 'Your session is ready.',
          nextItemId: modeGoalPending ? null : 'q-001',
          modeGoalPending,
          activityProgress: {
            answered: 0,
            setSize: controller.practice.setSize,
            complete: false,
          },
        }),
      });
      return;
    }

    if (body.modeTransition === true) {
      const mode = applyMode(typeof body.simulationMode === 'string' ? body.simulationMode : 'standard');
      if (mode !== 'standard') beginActivity(mode, body.activityId);
      const modeGoalPending = mode !== 'standard' && controller.focusGate;
      if (mode === 'standard') {
        const action = typeof body.examAction === 'string' ? body.examAction : '';
        const examId = await startStandardExam(body, action);
        await route.fulfill({
          status: 200,
          json: turnPayload({
            responseText: 'Your interview is ready.',
            examRunId: examId,
            nextItemId: controller.interview.startIndex > 0 ? `q-${String(controller.interview.startIndex + 1).padStart(3, '0')}` : 'q-001',
          }),
        });
        return;
      }
      controller.practice.answers = 0;
      if (typeof body.activityId === 'string') controller.practice.activityId = body.activityId;
      await route.fulfill({
        status: 200,
        json: turnPayload({
          responseText: 'Your session is ready.',
          nextItemId: 'q-001',
          modeGoalPending,
          activityProgress: {
            answered: 0,
            setSize: controller.practice.setSize,
            complete: false,
          },
        }),
      });
      return;
    }

    if (body.modeGoalResponse === true) {
      const mode = applyMode(typeof body.simulationMode === 'string' ? body.simulationMode : controller.practice.mode);
      controller.focusGate = false;
      const hasSelection = body.allFocusAreas === true
        || body.confirmFocus === true
        || (Array.isArray(body.focusAreaIds) && body.focusAreaIds.length > 0);
      if (hasSelection) storedFocus = true;
      if (mode !== 'standard') beginActivity(mode, body.activityId);
      await route.fulfill({
        status: 200,
        json: turnPayload({
          responseText: 'Your session is ready.',
          nextItemId: 'q-001',
        }),
      });
      return;
    }

    if (typeof body.transcript === 'string') {
      const mode = applyMode(typeof body.simulationMode === 'string' ? body.simulationMode : controller.practice.mode);
      if (typeof body.activityId === 'string') controller.practice.activityId = body.activityId;
      if (mode === 'standard') {
        controller.interview.answers += 1;
        const answered = controller.interview.startIndex + controller.interview.answers;
        const civicsComplete = answered >= controller.interview.total;
        const examId = controller.interview.examId ?? fallbackExamId;
        // English included: a civics pass (simulated as every civics answer
        // correct) moves to reading practice instead of completing the exam.
        const entersReading = civicsComplete
          && controller.interview.includeEnglish
          && controller.interview.englishStage === 'none';
        const complete = civicsComplete && !entersReading;
        if (entersReading) controller.interview.englishStage = 'reading';
        else if (complete) controller.interview.englishStage = 'complete';
        if (examId && !examId.startsWith('11111111')) {
          const patch: Row = {
            current_index: answered,
            updated_at: nowIso(),
            ...(entersReading ? { english_stage: 'reading' } : {}),
            ...(complete
              ? {
                status: 'completed',
                completed_at: nowIso(),
                duration_seconds: 180,
                report_markdown: 'Interview report summary.',
                ...(controller.interview.includeEnglish ? { english_stage: 'complete' } : {}),
              }
              : {}),
          };
          const updated = await db.from('mock_exams').update(patch as never).eq('id', examId);
          if (updated.error) throw new Error(`update mock exam: ${updated.error.message}`);
        }
        await route.fulfill({
          status: 200,
          json: turnPayload({
            responseText: entersReading
              ? 'You have finished the civics questions. Next is English reading practice.'
              : complete ? 'Your interview is complete.' : 'Thank you. Next question.',
            verdict: 'correct',
            examRunId: complete ? null : examId,
            nextItemId: complete || entersReading ? null : `q-${String(answered + 1).padStart(3, '0')}`,
            examCompleted: complete,
            examReviewId: complete ? examId : null,
            examStage: entersReading ? 'reading' : complete ? 'complete' : 'none',
          }),
        });
        return;
      }
      controller.practice.answers += 1;
      const answered = controller.practice.answers;
      const complete = answered >= controller.practice.setSize;
      await route.fulfill({
        status: 200,
        json: turnPayload({
          responseText: complete ? 'That is the end of this set.' : 'Correct! Here is the next question.',
          verdict: 'correct',
          nextItemId: complete ? null : `q-${String(answered + 1).padStart(3, '0')}`,
          activityProgress: {
            answered,
            setSize: controller.practice.setSize,
            complete,
            endReason: complete ? 'set_complete' : null,
          },
        }),
      });
      return;
    }

    await route.fulfill({ status: 200, json: turnPayload() });
  });

  await page.route('**/complete-session', async (route) => {
    await route.fulfill({
      status: 200,
      json: { success: true, date: FROZEN_NOW_ISO.slice(0, 10), reportMarkdown: 'Daily progress report.' },
    });
  });

  return controller;
}
