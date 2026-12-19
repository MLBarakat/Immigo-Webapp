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
}

export interface EngineExpectation {
  plan: RecommendationPlan;
  snapshotId: string;
  practiceSetPlan: SetPlanExpectation | null;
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
  practice: { answers: number; setSize: number; activityId: string | null };
  interview: { examId: string | null };
  examReview: SeededExamReview | null;
  /** The frozen practice set the mock serves for this persona (from the engine). */
  expectedSetPlan: SetPlanExpectation | null;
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
  const setPlan = expectation.practiceSetPlan;
  const controller: EngineMockController = {
    expectation,
    requests: { recommendations: [], transcript: [] },
    practice: { answers: 0, setSize: setPlan?.size ?? 5, activityId: null },
    interview: { examId: examReview?.examId ?? null },
    examReview,
    expectedSetPlan: setPlan,
  };
  const practiceMode: 'practice' | 'study' = expectation.plan.sessionPlan.mode === 'study' ? 'study' : 'practice';
  const interviewExamId = examReview?.examId ?? '11111111-1111-4111-8111-111111111111';

  await page.route('**/recommendations', async (route) => {
    const body = requestObject(route);
    controller.requests.recommendations.push(body);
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
        snapshotId: expectation.snapshotId,
        plan: expectation.plan,
        ...(setPlan ? { nextSet: setPlan } : {}),
        todayProgress: {
          answeredToday: expectation.practiceAnsweredToday,
          budget: expectation.practiceDailyTarget,
        },
        ...(expectation.comeBack ? { comeBack: expectation.comeBack } : {}),
      },
    });
  });

  await page.route('**/transcript', async (route) => {
    const body = requestObject(route);
    controller.requests.transcript.push(body);

    if (body.welcomeBanner === true) {
      await route.fulfill({ status: 200, json: { responseText: 'A short daily note.', isNewUser: false } });
      return;
    }

    if (body.activitySummary === true) {
      const activityId = typeof body.activityId === 'string' ? body.activityId : 'ui-activity';
      const answered = controller.practice.activityId === activityId ? controller.practice.answers : 0;
      const correct = answered;
      await route.fulfill({
        status: 200,
        json: {
          activityId,
          mode: 'practice',
          outcome: 'completed',
          answered,
          correct,
          partial: 0,
          incorrect: 0,
          firstTry: { eligible: answered, clean: answered },
          focusAreas: [],
          dueCount: null,
          questionsStudied: null,
          position: null,
          durationMinutes: 3,
          interrupted: false,
          completed: true,
          recommendation: null,
          setPlan: setPlan
            ? { size: setPlan.size, kind: setPlan.kind, estMinutes: setPlan.estMinutes, reasons: setPlan.reasons }
            : null,
          options: setPlan
            ? [{ id: 'next-set', kind: 'next_set', size: setPlan.size, estMinutes: setPlan.estMinutes, recommended: true }]
            : [],
          todayProgress: {
            answeredToday: expectation.practiceAnsweredToday,
            budget: expectation.practiceDailyTarget,
          },
          comeBack: expectation.comeBack,
          tomorrow: { due: 3, newItems: 2 },
        },
      });
      return;
    }

    if (body.examReview === true) {
      const review = examReview ?? {
        examId: interviewExamId,
        scorecard: {
          testVersion: '2020',
          civics: { correct: 0, incorrect: 0, total: 0, accuracyPercent: 0, passAt: 12, thresholdReached: false },
          english: { included: false, readingPassed: null, writingPassed: null },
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
            recommendedMode: practiceMode,
            recommendationReason: 'Practice will reinforce the weaker areas.',
            recommendedChoice: practiceMode,
          },
          scorecard: review.scorecard,
          questionOutcomes: review.questionOutcomes,
          suggestedFocus: [{ id: 'rights-and-responsibilities', label: 'Rights and Responsibilities' }],
        },
      });
      return;
    }

    if (body.sessionStart === true) {
      if (typeof body.activityId === 'string') controller.practice.activityId = body.activityId;
      const mode = typeof body.simulationMode === 'string' ? body.simulationMode : 'practice';
      if (mode === 'standard') {
        await route.fulfill({
          status: 200,
          json: turnPayload({
            responseText: 'Your interview is ready.',
            examRunId: interviewExamId,
            nextItemId: 'q-002',
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        json: turnPayload({
          responseText: 'Your session is ready.',
          nextItemId: 'q-001',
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
      const mode = typeof body.simulationMode === 'string' ? body.simulationMode : 'standard';
      await route.fulfill({
        status: 200,
        json: mode === 'standard'
          ? turnPayload({
            responseText: 'Your interview is ready.',
            examRunId: interviewExamId,
            nextItemId: 'q-002',
          })
          : turnPayload({
            responseText: 'Your session is ready.',
            nextItemId: 'q-001',
          }),
      });
      return;
    }

    if (body.modeGoalResponse === true) {
      if (typeof body.activityId === 'string') controller.practice.activityId = body.activityId;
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
      if (typeof body.activityId === 'string') controller.practice.activityId = body.activityId;
      const mode = typeof body.simulationMode === 'string' ? body.simulationMode : 'practice';
      if (mode === 'standard') {
        await route.fulfill({
          status: 200,
          json: turnPayload({
            responseText: 'Thank you. Next question.',
            verdict: 'correct',
            examRunId: typeof body.examRunId === 'string' ? body.examRunId : interviewExamId,
            nextItemId: 'q-003',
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
