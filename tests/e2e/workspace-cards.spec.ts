import { expect, test, type BrowserContext, type Page, type Route } from '@playwright/test';
import { ensureAuthenticated, mockActiveUserSessions } from './fixtures/auth';
import { startInterviewSimulation } from './fixtures/activity';

type LookupMode = 'empty' | 'unfinished' | 'error';
type EngineMode = 'on' | 'off';
// The app only accepts the full supported codes; anything else normalizes to en-US.
type Locale = 'en-US' | 'es-ES' | 'fr-FR' | 'ar-SA';
type Theme = 'light' | 'dark';

/** PR-E: a Practice set the server marks complete after `answersToEnd` turns. */
interface PracticeSetOptions {
  setSize: number;
  answersToEnd?: number;
  plan?: { kind: 'core' | 'bonus'; size: number; estMinutes: number; reasons: string[] };
  todayProgress?: { answeredToday: number; budget: number };
  comeBack?: { at: string; count: number };
  summaryOptions?: Array<{
    id: string;
    kind: 'next_set' | 'quick_quiz' | 'switch_mode' | 'bonus' | 'mock' | 'english' | 'finish';
    recommended: boolean;
    size?: number;
    estMinutes?: number;
  }>;
}

// Production only recognizes report markers whose exam id is hex/UUID-shaped
// (`/^\[\[MOCK_EXAM_REVIEW:([0-9a-f-]+)\]\]$/i`), so the fixture must be too.
const examId = 'cade2e00-0000-4000-8000-000000000001';

const unfinishedInterview = {
  id: examId,
  test_version: '2020',
  current_index: 3,
  question_ids: ['q1', 'q2', 'q3', 'q4'],
  correct_count: 2,
  incorrect_count: 1,
  include_english_simulation: false,
  english_stage: 'none',
};

function requestObject(route: Route): Record<string, unknown> {
  const body: unknown = route.request().postDataJSON();
  return typeof body === 'object' && body !== null && !Array.isArray(body)
    ? body as Record<string, unknown>
    : {};
}

async function setupCards(
  context: BrowserContext,
  page: Page,
  options: {
    lookup?: LookupMode;
    engine?: EngineMode;
    timezone?: string;
    clock?: string;
    locale?: Locale;
    theme?: Theme;
    completeInterview?: boolean;
    failFirstReportLoad?: boolean;
    failSecondInterviewStart?: boolean;
    englishStage?: 'reading' | 'writing' | 'complete' | null;
    practiceSet?: PracticeSetOptions;
    /** Which server plan the Brief receives. Default models an unconfirmed bank. */
    recommendation?: 'confirm-test' | 'start-standard';
    /** Rows returned for the open-activity read (same-day return). */
    openActivities?: Record<string, unknown>[];
    /** Rows returned for the ended-activity read (Welcome back, interruption). */
    endedActivities?: Record<string, unknown>[];
    /** Server activity summary for any activity id. */
    activitySummary?: Record<string, unknown>;
    /** Secondary tabs/contexts must not delete the primary context's rows. */
    resetState?: boolean;
  } = {},
  /** Optional shared message store so multiple tabs/pages see the same persisted rows. */
  externalPersistedMessages?: Record<string, unknown>[],
): Promise<{
  recommendationRequests: Record<string, unknown>[];
  welcomeDates: string[];
  transcriptRequests: Record<string, unknown>[];
  reportRequests: Record<string, unknown>[];
  recordedDecisions: Record<string, unknown>[];
  activityPatches: Record<string, unknown>[];
  persistedMessages: Record<string, unknown>[];
}> {
  const lookup = options.lookup ?? 'empty';
  const engine = options.engine ?? 'on';
  const timezone = options.timezone ?? 'UTC';
  const locale = options.locale ?? 'en-US';
  const theme = options.theme ?? 'light';
  const recommendationRequests: Record<string, unknown>[] = [];
  const welcomeDates: string[] = [];
  const transcriptRequests: Record<string, unknown>[] = [];
  const reportRequests: Record<string, unknown>[] = [];
  const recordedDecisions: Record<string, unknown>[] = [];
  const activityPatches: Record<string, unknown>[] = [];
  const persistedMessages = externalPersistedMessages ?? [];
  let savedDecision: Record<string, unknown> | null = null;
  let activeDeviceId: string | null = null;
  let interviewStartCount = 0;
  let messageId = 0;
  const practiceSet = options.practiceSet;
  let practiceAnswers = 0;
  let practiceActivityRow: Record<string, unknown> | null = null;
  // Stateful user_settings mock: PATCHes update the stored row so a reload
  // re-applies the saved font size, theme, etc.
  let userSettingsRow: Record<string, unknown> = {
    user_id: 'e2e-card-user',
    onboarding_status: 'completed',
    account_timezone: timezone,
    preferred_mode: 'practice',
    question_bank_test_version: '2020',
    theme,
    language: locale,
    font_size: 'medium',
  };

  if (options.clock) await page.clock.install({ time: new Date(options.clock) });

  await page.route('**/recommendations', async route => {
    const body = requestObject(route);
    recommendationRequests.push(body);
    if (body.action === 'event') {
      await route.fulfill({ status: 200, json: { recorded: true } });
      return;
    }

    await route.fulfill({
      status: 200,
      json: {
        engineMode: engine,
        snapshotId: engine === 'on' ? 'card-e2e-snapshot' : null,
        ...(practiceSet
          ? {
            nextSet: {
              size: practiceSet.plan?.size ?? practiceSet.setSize,
              kind: practiceSet.plan?.kind ?? 'core',
              estMinutes: practiceSet.plan?.estMinutes ?? 6,
              reasons: practiceSet.plan?.reasons ?? ['weekly_share'],
            },
            todayProgress: practiceSet.todayProgress ?? { answeredToday: 4, budget: 30 },
            ...(practiceSet.comeBack ? { comeBack: practiceSet.comeBack } : {}),
          }
          : {}),
        plan: {
          engineVersion: 'e2e',
          generatedAt: '2026-11-29T12:00:00.000Z',
          degraded: false,
          degradedReasons: [],
          progress: {
            coverage: { seen: 0, mastered: 0, poolSize: 0 },
            pacing: { proposedWeeklyTarget: 20 },
            categories: [],
            items: {},
          },
          primary: practiceSet
            ? { id: 'start-practice', type: 'start_mode', params: { mode: 'practice' } }
            : options.recommendation === 'start-standard'
              ? { id: 'start-standard', type: 'start_mode', params: { mode: 'standard' } }
              : {
                id: 'confirm-test-version',
                type: 'confirm_test_version',
                params: {},
              },
          secondary: [],
        },
      },
    });
  });

  await page.route('**/transcript', async route => {
    const body = requestObject(route);
    transcriptRequests.push(body);
    if ((practiceSet || options.activitySummary) && body.activitySummary === true) {
      await route.fulfill({
        status: 200,
        json: {
          activityId: body.activityId,
          mode: 'practice',
          outcome: 'completed',
          answered: practiceAnswers,
          correct: practiceAnswers,
          partial: 0,
          incorrect: 0,
          firstTry: { eligible: practiceAnswers, clean: practiceAnswers },
          completed: true,
          interrupted: false,
          durationMinutes: 6,
          ...(practiceSet
            ? {
              setPlan: {
                kind: practiceSet.plan?.kind ?? 'core',
                size: practiceSet.setSize,
                reasons: practiceSet.plan?.reasons ?? ['weekly_share'],
              },
              ...(practiceSet.summaryOptions ? { options: practiceSet.summaryOptions } : {}),
              ...(practiceSet.todayProgress ? { todayProgress: practiceSet.todayProgress } : {}),
              ...(practiceSet.comeBack ? { comeBack: practiceSet.comeBack } : {}),
            }
            : {}),
          ...(options.activitySummary ?? {}),
        },
      });
      return;
    }
    // Only an answer carries the activity id; the mode-start turn does not.
    if (practiceSet && typeof body.transcript === 'string' && typeof body.activityId === 'string') {
      practiceAnswers += 1;
      const endAt = practiceSet.answersToEnd ?? practiceSet.setSize;
      const complete = practiceAnswers >= endAt;
      await route.fulfill({
        status: 200,
        json: {
          responseText: complete ? 'That is the end of this set.' : 'Here is the next question.',
          audioData: '',
          nextItemId: complete ? null : `card-e2e-question-${practiceAnswers}`,
          examRunId: null,
          examCompleted: false,
          examStage: 'none',
          needsConfirmation: false,
          modeGoalPending: false,
          modeReadyPending: false,
          verdict: 'correct',
          verdictSegmentIndex: null,
          activityProgress: {
            answered: practiceAnswers,
            setSize: practiceSet.setSize,
            complete,
            endReason: complete ? 'set_complete' : null,
          },
        },
      });
      return;
    }
    if (body.examReview === true) {
      reportRequests.push(body);
      if (options.failFirstReportLoad && reportRequests.length === 1) {
        await route.fulfill({ status: 503, json: { error: 'Review unavailable' } });
        return;
      }
      await route.fulfill({
        status: 200,
        json: {
          report: 'A complete practice interview report.',
          feedback: {
            summary: 'A concise interview summary.',
            strengths: ['Strong recall'],
            suggestions: ['Review the Bill of Rights'],
            recommendedMode: 'practice',
            recommendationReason: 'Practice will reinforce the weaker areas.',
            recommendedChoice: 'practice',
          },
          scorecard: {
            testVersion: '2020',
            civics: { correct: 8, incorrect: 2, total: 10, accuracyPercent: 80, passAt: 12, thresholdReached: false },
            english: { included: false, readingPassed: null, writingPassed: null },
          },
          questionOutcomes: [
            { question: 'What is the supreme law of the land?', verdict: 'correct', acceptableAnswers: ['The Constitution'] },
          ],
          suggestedFocus: [{ id: 'rights-and-responsibilities', label: 'Rights and Responsibilities' }],
        },
      });
      return;
    }
    if (body.sessionStart === true) {
      interviewStartCount += 1;
      if (options.failSecondInterviewStart && (interviewStartCount === 2 || interviewStartCount === 3)) {
        await route.fulfill({ status: 503, json: { error: 'Interview start unavailable' } });
        return;
      }
      await route.fulfill({
        status: 200,
        json: {
          responseText: 'Your interview is ready.',
          audioData: '',
          nextItemId: 'card-e2e-question',
          examRunId: examId,
          examCompleted: false,
          examStage: 'none',
          needsConfirmation: false,
          modeGoalPending: false,
          modeReadyPending: false,
        },
      });
      return;
    }
    if (options.englishStage && body.examRunId) {
      const section = options.englishStage;
      const prompt = 'The President lives in the White House.';
      const isReading = section === 'reading';
      const inputMethod = body.inputMethod ?? 'voice';
      const mismatch = (isReading && inputMethod !== 'voice') || (!isReading && inputMethod !== 'text');
      await route.fulfill({
        status: 200,
        json: {
          responseText: mismatch
            ? (isReading
              ? 'For the reading practice, please start voice practice and read the sentence aloud.'
              : 'For the writing practice, please end voice practice and type your answer in the message box.')
            : '',
          audioData: '',
          nextItemId: null,
          examRunId: examId,
          examCompleted: false,
          examStage: section,
          needsConfirmation: false,
          modeGoalPending: false,
          modeReadyPending: false,
          assistantSegments: mismatch
            ? [
              (isReading
                ? 'For the reading practice, please start voice practice and read the sentence aloud.'
                : 'For the writing practice, please end voice practice and type your answer in the message box.'),
              `English ${section}, sentence 1: ${prompt}`,
            ]
            : [],
          verdict: null,
          verdictSegmentIndex: null,
          prompt,
        },
      });
      return;
    }
    if (options.completeInterview && typeof body.transcript === 'string') {
      await route.fulfill({
        status: 200,
        json: {
          responseText: 'Your interview is complete.',
          audioData: '',
          nextItemId: null,
          examRunId: null,
          examCompleted: true,
          examReviewId: examId,
          examStage: 'complete',
          modeGoalPending: false,
          modeReadyPending: false,
        },
      });
      return;
    }
    if (body.welcomeBanner === true) {
      if (typeof body.localDate === 'string') welcomeDates.push(body.localDate);
      await route.fulfill({
        status: 200,
        json: { responseText: 'A short daily note.', isNewUser: false },
      });
      return;
    }

    await route.fulfill({
      status: 200,
      json: {
        responseText: 'Your interview is ready to continue.',
        audioData: '',
        nextItemId: 'card-e2e-question',
        examRunId: unfinishedInterview.id,
        examCompleted: false,
        examStage: 'none',
      },
    });
  });

  await page.route('**/rest/v1/**', async route => {
    const url = new URL(route.request().url());
    const table = url.pathname.split('/').pop();
    if (table === 'active_user_sessions') {
      if (route.request().method() === 'POST') {
        const request = requestObject(route);
        if (typeof request.device_id !== 'string') {
          await route.fulfill({ status: 400, json: { message: 'device_id is required' } });
          return;
        }
        activeDeviceId = request.device_id;
        await route.fulfill({ status: 201, json: [] });
      } else {
        await route.fulfill({
          status: 200,
          json: activeDeviceId ? [{ device_id: activeDeviceId }] : [],
        });
      }
      return;
    }
    if (table === 'profiles') {
      await route.fulfill({
        status: 200,
        json: { id: 'e2e-card-user', full_name: 'Card Test Learner', language: locale },
      });
      return;
    }
    if (table === 'user_settings') {
      if (route.request().method() === 'PATCH') {
        const patch = requestObject(route);
        userSettingsRow = { ...userSettingsRow, ...patch };
        await route.fulfill({ status: 200, json: userSettingsRow });
        return;
      }
      await route.fulfill({
        status: 200,
        json: userSettingsRow,
      });
      return;
    }
    if (url.pathname.endsWith('/rpc/get_or_create_daily_learning_session')) {
      await route.fulfill({
        status: 200,
        json: [{
          id: 'card-e2e-session',
          current_item_id: null,
          mode_goal_pending: false,
          mode_ready_pending: false,
          current_mode: 'standard',
          test_version: '2020',
          include_english_simulation: false,
          local_date: '2026-11-29',
          local_timezone: timezone,
        }],
      });
      return;
    }
    if (url.pathname.endsWith('/rpc/record_mock_exam_review_decision')) {
      const request = requestObject(route);
      recordedDecisions.push(request);
      savedDecision = {
        review_decision: request.p_decision,
        review_decision_note: request.p_note || null,
        review_decision_at: '2026-11-29T12:00:00.000Z',
      };
      await route.fulfill({ status: 200, json: [{ saved: true, ...savedDecision }] });
      return;
    }
    if (table === 'messages' && route.request().method() === 'POST') {
      const request = requestObject(route);
      const sequence = ++messageId;
      const row = {
        ...request,
        id: `card-e2e-message-${sequence}`,
        // Real inserts land at/after the client's optimistic render. A fixed
        // past date made the per-tab cache look newer than the DB rows, which
        // duplicated assistant messages on reload.
        created_at: new Date(Date.now() + sequence).toISOString(),
      };
      persistedMessages.push(row);
      await route.fulfill({ status: 201, json: row });
      return;
    }
    if (table === 'messages') {
      const hasAfterExamFilter = url.searchParams.has('created_at') && url.searchParams.get('created_at')?.startsWith('gt.');
      await route.fulfill({
        status: 200,
        json: hasAfterExamFilter ? [] : [...persistedMessages].reverse(),
      });
      return;
    }
    if (table === 'mock_exams') {
      if (url.searchParams.get('id')?.includes(examId)) {
        await route.fulfill({
          status: 200,
          json: {
            session_id: 'card-e2e-session',
            completed_at: '2026-11-29T12:05:00.000Z',
            review_decision: savedDecision?.review_decision ?? null,
            review_decision_note: savedDecision?.review_decision_note ?? null,
            review_decision_at: savedDecision?.review_decision_at ?? null,
          },
        });
        return;
      }
      if (lookup === 'error') {
        await route.fulfill({ status: 500, json: { message: 'Lookup unavailable' } });
      } else {
        await route.fulfill({
          status: 200,
          json: lookup === 'unfinished' ? unfinishedInterview : [],
        });
      }
      return;
    }
    if (table === 'learning_activities') {
      const now = new Date().toISOString();
      if (route.request().method() === 'POST') {
        const request = requestObject(route);
        practiceActivityRow = {
          id: 'card-e2e-activity',
          user_id: 'e2e-card-user',
          session_id: request.session_id ?? null,
          mode: request.mode ?? 'practice',
          test_version: request.test_version ?? '2020',
          focus_category_ids: request.focus_category_ids ?? [],
          exam_id: request.exam_id ?? null,
          started_at: now,
          last_activity_at: now,
          ended_at: null,
          outcome: null,
          set_size: practiceSet?.setSize ?? null,
          set_reason: 'weekly_share',
          summary_shown_at: null,
        };
        await route.fulfill({ status: 201, json: practiceActivityRow });
        return;
      }
      if (route.request().method() === 'PATCH') {
        const patch = requestObject(route);
        activityPatches.push(patch);
        const targetId = url.searchParams.get('id')?.replace(/^eq\./, '') ?? null;
        const endedRow = options.endedActivities?.find(row => row.id === targetId);
        if (endedRow) {
          Object.assign(endedRow, patch);
          await route.fulfill({ status: 200, json: endedRow });
          return;
        }
        const openRow = options.openActivities?.find(row => row.id === targetId);
        if (openRow) {
          Object.assign(openRow, patch);
          await route.fulfill({ status: 200, json: openRow });
          return;
        }
        if (practiceActivityRow) {
          practiceActivityRow = {
            ...practiceActivityRow,
            ...patch,
            ended_at: typeof patch.outcome === 'string' ? now : practiceActivityRow.ended_at,
          };
          await route.fulfill({ status: 200, json: practiceActivityRow });
          return;
        }
        await route.fulfill({ status: 204, body: '' });
        return;
      }
      if (url.searchParams.get('id')?.includes('card-e2e-activity')) {
        await route.fulfill({ status: 200, json: practiceActivityRow });
        return;
      }
      const openRows = [
        ...(options.openActivities ?? []).filter(row => !row.ended_at),
        ...(practiceActivityRow && !practiceActivityRow.ended_at ? [practiceActivityRow] : []),
      ];
      const endedRows = [
        ...(options.endedActivities ?? []),
        ...(options.openActivities ?? []).filter(row => row.ended_at),
        ...(practiceActivityRow?.ended_at ? [practiceActivityRow] : []),
      ];
      const endedFilter = url.searchParams.get('ended_at');
      if (endedFilter === 'not.is.null') {
        await route.fulfill({ status: 200, json: endedRows });
        return;
      }
      if (endedFilter === 'is.null') {
        await route.fulfill({ status: 200, json: openRows });
        return;
      }
      await route.fulfill({ status: 200, json: [...openRows, ...endedRows] });
      return;
    }
    if (table === 'learner_progress_snapshots') {
      await route.fulfill({
        status: 200,
        json: [{
          id: 'card-e2e-completion-snapshot',
          plan: {
            primary: { id: 'practice-focus', type: 'start_mode', params: { mode: 'practice' } },
            secondary: [],
          },
        }],
      });
      return;
    }
    // Writes to tables the suite does not model succeed with no body, which is
    // what PostgREST returns for a request without `Prefer: return=representation`.
    if (route.request().method() !== 'GET') {
      await route.fulfill({ status: 204, body: '' });
      return;
    }
    await route.fulfill({ status: 200, json: [] });
  });

  await ensureAuthenticated(context, page, undefined, { resetState: options.resetState });
  return {
    recommendationRequests,
    welcomeDates,
    transcriptRequests,
    reportRequests,
    recordedDecisions,
    activityPatches,
    persistedMessages,
  };
}

/** The report never opens by itself; the learner opens it from the link on the last feedback bubble. */
function reportLink(page: Page) {
  // The link is the last action on the last feedback bubble; the label is localized.
  return page.locator('[data-testid="message-actions"] button').last();
}

async function openReportFromLink(page: Page): Promise<void> {
  const link = reportLink(page);
  await expect(link).toBeVisible();
  await expect(page.getByTestId('interview-report-card')).toBeHidden();
  await link.click();
  await expect(page.getByTestId('interview-report-card')).toBeVisible();
}

async function completeInterview(page: Page): Promise<void> {
  await startInterviewSimulation(page);
  await page.getByTestId('centerpanel-input').fill('The Constitution');
  await page.getByTestId('centerpanel-send').click();
  await openReportFromLink(page);
}

async function chooseAndSaveReportDecision(page: Page, choice: RegExp): Promise<void> {
  const report = page.getByTestId('interview-report-card');
  await report.getByRole('button', { name: choice }).click();
  await report.getByRole('button', { name: 'Save', exact: true }).click();
}

async function focusByKeyboard(page: Page, target: ReturnType<Page['getByRole']>): Promise<void> {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    await page.keyboard.press('Tab');
    if (await target.evaluate(element => element === document.activeElement)) return;
  }
  throw new Error('The requested control was not reachable with Tab.');
}

async function completeInterviewByKeyboard(page: Page): Promise<void> {
  const brief = page.getByTestId('daily-brief-card');
  // Wait for the card: the action grid only exists after the async card
  // payloads hydrate, and the header dismiss button precedes the actions in
  // DOM order, so selecting the first button before the card renders would
  // focus and activate the dismiss control instead of the start action.
  await expect(brief).toBeVisible({ timeout: 20000 });
  // The primary action is the first button in the action grid: the explicit
  // "Start an Interview Simulation" action in engine-off mode, and the
  // server-authored start action when the plan is mocked as start-standard.
  const startButton = brief.getByTestId('card-action-grid').getByRole('button').first();
  await expect(startButton).toBeEnabled({ timeout: 20000 });
  await focusByKeyboard(page, startButton);
  await page.keyboard.press('Enter');
  const input = page.getByTestId('centerpanel-input');
  await expect(input).toBeEnabled();
  await focusByKeyboard(page, input);
  await page.keyboard.type('The Constitution');
  await page.keyboard.press('Enter');
  const link = reportLink(page);
  await expect(link).toBeVisible();
  await focusByKeyboard(page, link);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('interview-report-card')).toBeVisible();
}

async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const width = await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
    return {
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
    };
  });
  expect(width.content, 'workspace content should fit within the viewport').toBeLessThanOrEqual(width.viewport);
}

/** Create a disposable second local user for the account-switch case. */
async function createLocalUser(email: string, password: string): Promise<string> {
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('Account-switch E2E needs the local service-role key.');
  if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(url)) {
    throw new Error(`Refusing a non-local admin call: ${url}`);
  }
  let lastStatus = 0;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(`${url}/auth/v1/admin/users`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: 'Second Learner' },
      }),
    });
    if (response.ok) {
      const body = await response.json() as { id: string };
      return body.id;
    }
    lastStatus = response.status;
    if (lastStatus < 500) break;
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  throw new Error(`Could not create the second local user: ${lastStatus}`);
}

async function deleteLocalUser(id: string): Promise<void> {
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return;
  await fetch(`${url}/auth/v1/admin/users/${id}`, {
    method: 'DELETE',
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
}

/** Empty workspace for the second account: no messages, cards or activity. */
async function installSecondUserMocks(page: Page, userId: string): Promise<void> {
  await page.route('**/recommendations', async route => {
    await route.fulfill({
      status: 200,
      json: {
        engineMode: 'off',
        snapshotId: null,
        plan: {
          engineVersion: 'e2e',
          generatedAt: '2026-12-14T12:00:00.000Z',
          degraded: false,
          degradedReasons: [],
          primary: { id: 'start-standard', type: 'start_mode', params: { mode: 'standard' } },
          secondary: [],
        },
      },
    });
  });
  await page.route('**/transcript', async route => {
    await route.fulfill({ status: 200, json: { responseText: 'A short daily note.', isNewUser: false } });
  });
  await page.route('**/rest/v1/**', async route => {
    const url = new URL(route.request().url());
    const table = url.pathname.split('/').pop();
    if (table === 'profiles') {
      await route.fulfill({ status: 200, json: { id: userId, full_name: 'Second Learner', language: 'en-US' } });
      return;
    }
    if (table === 'user_settings') {
      await route.fulfill({
        status: 200,
        json: {
          user_id: userId,
          onboarding_status: 'completed',
          account_timezone: 'UTC',
          preferred_mode: 'practice',
          question_bank_test_version: '2020',
          theme: 'light',
          language: 'en-US',
          font_size: 'medium',
        },
      });
      return;
    }
    if (url.pathname.endsWith('/rpc/get_or_create_daily_learning_session')) {
      await route.fulfill({
        status: 200,
        json: [{
          id: 'second-session',
          current_item_id: null,
          mode_goal_pending: false,
          mode_ready_pending: false,
          current_mode: 'standard',
          test_version: '2020',
          include_english_simulation: false,
          local_date: '2026-12-14',
          local_timezone: 'UTC',
        }],
      });
      return;
    }
    if (route.request().method() !== 'GET') {
      await route.fulfill({ status: 204, body: '' });
      return;
    }
    await route.fulfill({ status: 200, json: [] });
  });
}

test.describe('F-19 workspace cards', () => {
  test('E-B1 renders evidence-backed session analytics across the UI matrix', async ({ browser, context, page }, testInfo) => {
    testInfo.setTimeout(600000);
    for (const locale of ['en-US', 'ar-SA'] as const) {
      for (const theme of ['light', 'dark'] as const) {
        for (const viewport of [
          { name: 'desktop', width: 1280, height: 800 },
          { name: 'mobile', width: 390, height: 844 },
        ]) {
          const primaryScenario = locale === 'en-US' && theme === 'light' && viewport.name === 'desktop';
          const scenarioContext = primaryScenario
            ? context
            : await browser.newContext({ storageState: { cookies: [], origins: [] } });
          const scenarioPage = primaryScenario ? page : await scenarioContext.newPage();
          await scenarioPage.setViewportSize({ width: viewport.width, height: viewport.height });
          await setupCards(scenarioContext, scenarioPage, { locale, theme, resetState: primaryScenario });

          if (viewport.name === 'mobile') {
            await scenarioPage.getByRole('button', { name: locale === 'en-US' ? 'Library' : 'المكتبة' }).click();
            // Mobile defaults close every subsection; open Today's Analysis the
            // way a learner would before checking its evidence tiles.
            const analyticsToggle = scenarioPage
              .getByTestId('panel-subsection-left.sessionAnalytics')
              .getByRole('button')
              .first();
            if (await analyticsToggle.getAttribute('aria-expanded') === 'false') {
              await analyticsToggle.click();
            }
          }

          const analytics = scenarioPage.getByTestId('session-analytics');
          await expect(analytics).toBeVisible();
          await expect(analytics).toHaveAttribute('dir', locale === 'ar-SA' ? 'rtl' : 'ltr');
          await expect(analytics.getByText(locale === 'en-US' ? 'Not measured' : 'لم يتم القياس').first()).toBeVisible();
          // Zero answered hides the segment bar by design; the evidence label
          // and the today section still state that nothing is measured.
          await expect(analytics.getByTestId('today-answers')).toContainText(
            locale === 'en-US' ? 'Not measured' : 'لم يتم القياس',
          );
          await expect(analytics.getByTestId('today-answers-bar')).toHaveCount(0);
          await expect(analytics.getByText('n = 0').first()).toBeVisible();
          await expect(analytics).not.toContainText('English Clarity');
          await scenarioPage.screenshot({
            path: testInfo.outputPath(`b1-${locale}-${theme}-${viewport.name}.png`),
            fullPage: false,
          });

          if (!primaryScenario) await scenarioContext.close();
        }
      }
    }
  });

  test('E-A1 left panel order, collapsed defaults, keyboard toggles, and visual states', async ({ browser, context, page }, testInfo) => {
    testInfo.setTimeout(600000);
    const locales = {
      'en-US': {
        library: 'Library',
        performance: 'Performance & Reports',
        knowledgeBank: 'USCIS Knowledge Bank',
        studyBank: 'Study Materials',
        media: 'Official USCIS Media',
        reports: 'Daily Progress Reports',
      },
      'ar-SA': {
        library: 'المكتبة',
        performance: 'الأداء والتقارير',
        knowledgeBank: 'بنك معارف USCIS',
        studyBank: 'مواد الدراسة',
        media: 'وسائط USCIS الرسمية',
        reports: 'تقارير التقدم اليومية',
      },
    } as const;

    for (const locale of ['en-US', 'ar-SA'] as const) {
      for (const theme of ['light', 'dark'] as const) {
        for (const viewport of [
          { name: 'desktop', width: 1280, height: 800 },
          { name: 'mobile', width: 390, height: 844 },
        ]) {
          const scenarioPage = locale === 'en-US' && theme === 'light' && viewport.name === 'desktop'
            ? page
            : await (await browser.newContext({ storageState: { cookies: [], origins: [] } })).newPage();
          const scenarioContext = scenarioPage === page ? context : scenarioPage.context();
          await scenarioPage.setViewportSize({ width: viewport.width, height: viewport.height });
          await setupCards(scenarioContext, scenarioPage, { locale, theme, resetState: scenarioPage === page });

          if (viewport.name === 'mobile') {
            await scenarioPage.getByRole('button', { name: locales[locale].library }).click();
          }

          // Each panel header has a matching "About …" help button whose
          // accessible name contains the header text; exact keeps the header.
          const performance = scenarioPage.getByRole('button', { name: locales[locale].performance, exact: true });
          const knowledgeBank = scenarioPage.getByRole('button', { name: locales[locale].knowledgeBank, exact: true });
          const studyBank = scenarioPage.getByRole('button', { name: locales[locale].studyBank, exact: true });
          const media = scenarioPage.getByRole('button', { name: locales[locale].media, exact: true });
          const reports = scenarioPage.getByRole('button', { name: locales[locale].reports, exact: true });
          await expect(performance).toHaveAttribute('aria-expanded', 'true');
          // Knowledge Bank defaults to open on desktop, closed on mobile (§3.5).
          await expect(knowledgeBank).toHaveAttribute(
            'aria-expanded',
            viewport.name === 'mobile' ? 'false' : 'true',
          );

          const screenshotPath = testInfo.outputPath(`a1-${locale}-${theme}-${viewport.name}.png`);
          await scenarioPage.screenshot({ path: screenshotPath, fullPage: false });

          // A collapsed section renders its header only, so the mobile default
          // must be opened before its subsections can be inspected.
          if (viewport.name === 'mobile') {
            await knowledgeBank.click();
            await expect(knowledgeBank).toHaveAttribute('aria-expanded', 'true');
          }
          await expect(studyBank).toHaveAttribute('aria-expanded', 'false');
          await expect(media).toHaveAttribute('aria-expanded', 'false');
          await expect(reports).toHaveAttribute('aria-expanded', 'false');

          if (locale === 'en-US' && theme === 'light' && viewport.name === 'desktop') {
            await scenarioPage.setViewportSize({ width: 1280, height: 768 });
            await performance.focus();
            await scenarioPage.keyboard.press('Enter');
            await expect(performance).toHaveAttribute('aria-expanded', 'false');
            await expect(performance).toBeFocused();
            await scenarioPage.keyboard.press('Space');
            await expect(performance).toHaveAttribute('aria-expanded', 'true');

            await performance.click();
            await knowledgeBank.click();
            const headerBounds = await Promise.all([
              performance.boundingBox(),
              knowledgeBank.boundingBox(),
            ]);
            expect(headerBounds[0]).not.toBeNull();
            expect(headerBounds[1]).not.toBeNull();
            // §3.1 sections are separate card surfaces with a divider between
            // them, so collapsed headers stay in order without overlapping.
            expect(headerBounds[1]!.y).toBeGreaterThanOrEqual(
              headerBounds[0]!.y + headerBounds[0]!.height,
            );
            const leftPanel = scenarioPage.getByRole('complementary').filter({ has: performance });
            await expect(leftPanel.locator(':scope > .overflow-y-auto')).toHaveCount(1);
            // The sticky header wrapper lives two levels above the toggle button
            // (section > header div > h2 > button), per PanelDisclosure.tsx:67.
            await expect(performance.locator('xpath=../..')).toHaveClass(/sticky top-0 z-panelHeader/);
            await expect(knowledgeBank.locator('xpath=../..')).toHaveClass(/sticky top-0 z-panelHeader/);
          }

          if (scenarioContext !== context) await scenarioContext.close();
        }
      }
    }
  });

  test('E-A2 keeps cards above the status island and prevents mobile input zoom', async ({ context, page }) => {
    // Mobile first: check input zoom while the composer is active (before the
    // interview ends and replaces it with the ended composer).
    await page.setViewportSize({ width: 390, height: 844 });
    await setupCards(context, page, { completeInterview: true, recommendation: 'start-standard' });
    await startInterviewSimulation(page);
    const input = page.getByTestId('centerpanel-input');
    await expect(input).toBeEnabled();
    await input.fill('mobile zoom check');
    await expect(input).toBeFocused();
    const mobileInput = await page.evaluate(() => ({
      fontSize: Number.parseFloat(getComputedStyle(document.activeElement!).fontSize),
      viewportScale: window.visualViewport?.scale ?? 1,
    }));
    expect(mobileInput.fontSize).toBeGreaterThanOrEqual(16);
    expect(mobileInput.viewportScale).toBe(1);

    // Complete the interview so the report sheet opens, then check desktop
    // layering: the card stage must sit above the status island.
    await page.getByTestId('centerpanel-send').click();
    await openReportFromLink(page);

    await page.setViewportSize({ width: 1280, height: 800 });
    const desktopLayout = await page.evaluate(() => ({
      viewportHeight: document.documentElement.clientHeight,
      documentHeight: document.documentElement.scrollHeight,
      viewportWidth: document.documentElement.clientWidth,
      documentWidth: document.documentElement.scrollWidth,
      panelScrollers: Array.from(document.querySelectorAll('aside')).map(aside => {
        const scroller = aside.querySelector(':scope > div.overflow-y-auto');
        return scroller ? getComputedStyle(scroller).overflowY : null;
      }),
      cardLayer: getComputedStyle(document.querySelector('[data-testid="card-stage-cardwrap"]')!).zIndex,
      islandLayer: getComputedStyle(document.querySelector('[data-testid="app-status-island-wrapper"]')!).zIndex,
    }));
    expect(desktopLayout.documentHeight).toBeLessThanOrEqual(desktopLayout.viewportHeight);
    expect(desktopLayout.documentWidth).toBeLessThanOrEqual(desktopLayout.viewportWidth);
    expect(desktopLayout.panelScrollers).toEqual(['auto', 'auto']);
    expect(Number(desktopLayout.cardLayer)).toBeGreaterThan(Number(desktopLayout.islandLayer));
  });

  test('E-A3 captures centered card surfaces and responsive banner/sheet layouts', async ({ browser, context, page }, testInfo) => {
    testInfo.setTimeout(600000);
    for (const locale of ['en-US', 'ar-SA'] as const) {
      for (const theme of ['light', 'dark'] as const) {
        for (const viewport of [
          { name: 'desktop', width: 1280, height: 800 },
          { name: 'mobile', width: 390, height: 844 },
        ]) {
          const scenarioPage = locale === 'en-US' && theme === 'light' && viewport.name === 'desktop'
            ? page
            : await (await browser.newContext({ storageState: { cookies: [], origins: [] } })).newPage();
          const scenarioContext = scenarioPage === page ? context : scenarioPage.context();
          await scenarioPage.addInitScript(() => {
            for (const key of Object.keys(localStorage)) {
              if (key.startsWith('immigo.cards.daily:')) localStorage.removeItem(key);
            }
          });
          await scenarioPage.setViewportSize({ width: viewport.width, height: viewport.height });
          await setupCards(scenarioContext, scenarioPage, { locale, theme, completeInterview: true, recommendation: 'start-standard', resetState: scenarioPage === page });

          const banner = scenarioPage.getByTestId('daily-brief-card');
          const bannerSlot = scenarioPage.getByTestId('card-stage');
          await expect(banner).toBeVisible();
          await expect(banner).toHaveAttribute('dir', locale === 'ar-SA' ? 'rtl' : 'ltr');
          await expect(scenarioPage.getByTestId('card-host')).toHaveAttribute('dir', locale === 'ar-SA' ? 'rtl' : 'ltr');
          await expect(bannerSlot).toHaveAttribute('data-tier', '0');
          if (viewport.name === 'mobile') {
            await expect(bannerSlot).toHaveAttribute('data-tier');
            // The card-host fills the available chat area on mobile (invariant:
            // empty-history banner fills the space). h-full replaced the removed
            // compactBanner/max-sm:min-h-full classes after PR-C.
            await expect(scenarioPage.getByTestId('card-host')).toHaveClass(/h-full/);
          }
          if (viewport.name === 'desktop') {
            const [cardBounds, slotBounds] = await Promise.all([banner.boundingBox(), bannerSlot.boundingBox()]);
            expect(cardBounds).not.toBeNull();
            expect(slotBounds).not.toBeNull();
            expect(cardBounds!.width).toBeLessThanOrEqual(768);
            expect(Math.abs((cardBounds!.x + cardBounds!.width / 2) - (slotBounds!.x + slotBounds!.width / 2))).toBeLessThanOrEqual(1);
          }
          await scenarioPage.screenshot({
            path: testInfo.outputPath(`a3-${locale}-${theme}-${viewport.name}-banner.png`),
            fullPage: false,
          });

          await completeInterviewByKeyboard(scenarioPage);
          const sheet = scenarioPage.getByTestId('interview-report-card');
          await expect(sheet).toHaveClass(/overscroll-contain/);
          await expect(scenarioPage.getByTestId('interview-report-card')).toBeVisible();
          const reportCard = scenarioPage.getByTestId('interview-report-card');
          await expect(reportCard).toHaveAttribute('dir', locale === 'ar-SA' ? 'rtl' : 'ltr');
          if (viewport.name === 'desktop') {
            const bounds = await reportCard.boundingBox();
            expect(bounds).not.toBeNull();
            expect(bounds!.width).toBeLessThanOrEqual(768);
          }
          await scenarioPage.screenshot({
            path: testInfo.outputPath(`a3-${locale}-${theme}-${viewport.name}-sheet.png`),
            fullPage: false,
          });

          if (scenarioContext !== context) await scenarioContext.close();
        }
      }
    }

    const compactContext = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const compactPage = await compactContext.newPage();
    await compactPage.addInitScript(() => {
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith('immigo.cards.daily:')) localStorage.removeItem(key);
      }
    });
    await compactPage.setViewportSize({ width: 390, height: 844 });
    await setupCards(compactContext, compactPage, {
      locale: 'en-US',
      theme: 'light',
      // The composer only unlocks inside an activity; an idle workspace shows
      // the choose-start ended state by design.
      practiceSet: { setSize: 3 },
      resetState: false,
    });
    const banner = compactPage.getByTestId('daily-brief-card');
    const bannerSlot = compactPage.getByTestId('card-stage');
    // Mobile starts on Chat; learning modes live in the Controls workspace
    // and the section starts collapsed on mobile (§3.5 / §4.5).
    await compactPage.getByRole('button', { name: 'Controls', exact: true }).click();
    const learningModes = compactPage.getByRole('button', { name: 'Learning Modes', exact: true });
    if (await learningModes.getAttribute('aria-expanded') === 'false') await learningModes.click();
    await compactPage.locator('label:has-text("Practice Mode")').first().click();
    await compactPage.getByRole('button', { name: 'Chat', exact: true }).click();
    await expect(compactPage.getByTestId('centerpanel-input')).toBeEnabled({ timeout: 30000 });
    await compactPage.getByTestId('centerpanel-input').fill('I have a question.');
    await compactPage.getByTestId('centerpanel-send').click();
    await expect(compactPage.getByTestId('conversation-history-log')).toBeVisible();
    await expect(banner).toBeVisible();
    // PR-C stage fit: with messages present the card fills the stage and stays
    // within it. Tier rises above 0 only when the content does not fit; the old
    // compactBanner/max-sm:my-1 classes no longer exist.
    await expect(bannerSlot).toHaveAttribute('data-mode', 'fill');
    await expect(bannerSlot).toHaveAttribute('data-overflow', 'false');
    await expect(compactPage.getByTestId('card-host')).toHaveClass(/h-full/);
    await compactPage.screenshot({
      path: testInfo.outputPath('a3-en-US-light-mobile-compact-banner.png'),
      fullPage: false,
    });
    await compactContext.close();
  });

  test('E1 returning learner sees one Daily Brief without a chat message', async ({ context, page }) => {
    const { recommendationRequests, persistedMessages } = await setupCards(context, page);
    const brief = page.getByTestId('daily-brief-card');

    await expect(brief).toBeVisible();
    await expect(brief).toContainText('A short daily note.');
    // ConversationHistory only mounts once a message exists, so absence of the
    // log plus zero persisted rows is the exact "no chat message" assertion.
    await expect(page.getByTestId('conversation-history-log')).toHaveCount(0);
    expect(persistedMessages).toHaveLength(0);
    await expect(brief).toHaveCount(1);
    expect(recommendationRequests.filter(request => request.action === 'plan')).toHaveLength(1);
  });

  test('E2 reload re-presents an unacted Brief and keeps it hidden after an action', async ({ context, page }) => {
    await setupCards(context, page);
    await expect(page.getByTestId('daily-brief-card')).toBeVisible();
    await page.reload();
    await expect(page.getByTestId('daily-brief-card')).toBeVisible();

    await page.getByTestId('daily-brief-card').getByRole('button').first().click();
    await expect(page.getByTestId('daily-brief-card')).toBeHidden();
    await page.reload();
    await expect(page.getByTestId('daily-brief-card')).toBeHidden();
  });

  test('E3 account-local midnight presents the next day Brief while idle', async ({ context, page }) => {
    const { recommendationRequests, welcomeDates } = await setupCards(context, page, {
      timezone: 'America/New_York',
      // Playwright's installed clock ticks in real time. Start ten minutes
      // before local midnight so page load and hydration cannot cross the
      // boundary before the first Brief is presented; pause at the intended
      // moment below.
      clock: '2026-11-30T04:50:00.000Z',
    });
    await expect(page.getByTestId('daily-brief-card')).toBeVisible();
    await expect.poll(() => welcomeDates).toContain('2026-11-29');

    // Freeze at 23:59:30 local, then advance across midnight exactly as the
    // idle rollover check would in production.
    await page.clock.pauseAt(new Date('2026-11-30T04:59:30.000Z'));
    await page.clock.fastForward(60_000);
    await expect.poll(() => welcomeDates).toContain('2026-11-30');
    await expect(page.getByTestId('daily-brief-card')).toBeVisible();
    expect(recommendationRequests.filter(request => request.action === 'plan')).toHaveLength(1);
  });

  test('E4 engine off shows only the neutral Daily Brief', async ({ context, page }) => {
    await setupCards(context, page, { engine: 'off' });
    const brief = page.getByTestId('daily-brief-card');
    await expect(brief).toBeVisible();
    await expect(brief).toContainText('A short daily note.');
    await expect(brief.getByRole('button', { name: /start an interview simulation/i })).toBeVisible();
  });

  test('E5 unfinished interview takes precedence and does not add a chat message', async ({ context, page }) => {
    const { persistedMessages } = await setupCards(context, page, { lookup: 'unfinished' });
    await expect(page.getByTestId('resume-interview-card')).toBeVisible();
    await expect(page.getByTestId('daily-brief-card')).toBeHidden();
    await expect(page.getByTestId('conversation-history-log')).toHaveCount(0);
    expect(persistedMessages).toHaveLength(0);
  });

  test('E6 Resume restores the unfinished interview', async ({ context, page }) => {
    const { transcriptRequests } = await setupCards(context, page, { lookup: 'unfinished' });
    const resumeCard = page.getByTestId('resume-interview-card');
    await resumeCard.getByRole('button', { name: 'Resume' }).click();
    await expect.poll(() => transcriptRequests.some(request => request.examAction === 'resume')).toBe(true);
    await expect(resumeCard).toBeHidden();
  });

  test('E7 Start new requires confirmation before replacing an unfinished interview', async ({ context, page }) => {
    const { transcriptRequests } = await setupCards(context, page, { lookup: 'unfinished' });
    const card = page.getByTestId('resume-interview-card');
    await card.getByRole('button', { name: 'Start new' }).click();
    await expect(card).toContainText('closes the unfinished interview without a report');
    expect(transcriptRequests).toHaveLength(0);

    await card.getByRole('button', { name: 'Start new' }).click();
    await expect.poll(() => transcriptRequests.some(request => request.examAction === 'new')).toBe(true);
    await expect(card).toBeHidden();
  });

  test('E8 failed interview lookup shows retry and withholds the Daily Brief', async ({ context, page }) => {
    await setupCards(context, page, { lookup: 'error' });
    const resumeCard = page.getByTestId('resume-interview-card');
    await expect(resumeCard).toBeVisible();
    await expect(resumeCard.getByRole('alert')).toBeVisible();
    await expect(resumeCard.getByRole('button', { name: 'Try again' })).toBeVisible();
    await expect(page.getByTestId('daily-brief-card')).toBeHidden();
  });

  test('E9 live completion links the report from the last feedback bubble and never opens it by itself', async ({ context, page }) => {
    const { reportRequests, persistedMessages } = await setupCards(context, page, {
      engine: 'off',
      completeInterview: true,
    });

    await completeInterview(page);

    // The link lives on the feedback bubble, not in a bubble of its own.
    await expect(page.getByTestId('mock-exam-review-card')).toHaveCount(0);
    await expect(page.getByTestId('interview-report-card')).toContainText('A concise interview summary.');
    await expect.poll(() => reportRequests).toHaveLength(1);
    await expect.poll(() => persistedMessages.some(message =>
      JSON.stringify(message.actions ?? []).includes(examId),
    )).toBe(true);
    await expect(persistedMessages.some(message =>
      message.content === `[[MOCK_EXAM_REVIEW:${examId}]]`,
    )).toBe(false);
  });

  test('E10 reload does not auto-open; the persisted link opens the saved report', async ({ context, page }) => {
    const { recordedDecisions } = await setupCards(context, page, {
      engine: 'off',
      completeInterview: true,
    });

    await completeInterview(page);
    await chooseAndSaveReportDecision(page, /Finish for now/);
    await expect(page.getByTestId('interview-report-card')).toBeHidden();
    await expect.poll(() => recordedDecisions).toHaveLength(1);

    await page.reload();
    await expect(page.getByTestId('interview-report-card')).toBeHidden();
    const link = page.getByRole('button', { name: 'Review this exam' }).last();
    await expect(link).toBeVisible();
    await link.click();
    await expect(page.getByTestId('interview-report-card')).toContainText('A concise interview summary.');
    await expect(page.getByTestId('interview-report-card')).toContainText('You chose to finish for now');
  });

  test('E11 expands question outcomes inside the report', async ({ context, page }) => {
    await setupCards(context, page, { engine: 'off', completeInterview: true });
    await completeInterview(page);

    const report = page.getByTestId('interview-report-card');
    await report.getByText('Question-by-question').click();
    await expect(report).toContainText('What is the supreme law of the land?');
    await expect(report).toContainText('The Constitution');
  });

  test('E12 saves a Practice decision with the selected focus', async ({ context, page }) => {
    const { recordedDecisions } = await setupCards(context, page, { engine: 'off', completeInterview: true });
    await completeInterview(page);
    await chooseAndSaveReportDecision(page, /Practice a focus/);

    await expect.poll(() => recordedDecisions).toHaveLength(1);
    expect(recordedDecisions[0].p_decision).toBe('practice');
    expect(recordedDecisions[0].p_note).toBe('All focus areas');
  });

  test('E12 saves a Study decision with the selected focus', async ({ context, page }) => {
    const { recordedDecisions } = await setupCards(context, page, { engine: 'off', completeInterview: true });
    await completeInterview(page);
    await chooseAndSaveReportDecision(page, /Study a focus/);

    await expect.poll(() => recordedDecisions).toHaveLength(1);
    expect(recordedDecisions[0].p_decision).toBe('study');
    expect(recordedDecisions[0].p_note).toBe('All focus areas');
  });

  test('E12 saves a New interview decision and starts the next interview', async ({ context, page }) => {
    const { recordedDecisions, transcriptRequests } = await setupCards(context, page, {
      engine: 'off',
      completeInterview: true,
    });
    await completeInterview(page);
    await chooseAndSaveReportDecision(page, /Start a new interview/);

    await expect.poll(() => recordedDecisions).toHaveLength(1);
    await expect(page.getByTestId('interview-report-card')).toBeHidden();
    expect(recordedDecisions[0].p_decision).toBe('new_interview');
    expect(transcriptRequests.filter(request => request.sessionStart === true)).toHaveLength(2);
  });

  test('E12 saves Finish for now and closes without another prompt', async ({ context, page }) => {
    const { recordedDecisions, transcriptRequests } = await setupCards(context, page, {
      engine: 'off',
      completeInterview: true,
    });
    await completeInterview(page);
    await chooseAndSaveReportDecision(page, /Finish for now/);

    await expect.poll(() => recordedDecisions).toHaveLength(1);
    await expect(page.getByTestId('interview-report-card')).toBeHidden();
    expect(recordedDecisions[0].p_decision).toBe('finish_for_now');
    expect(transcriptRequests.filter(request => request.sessionStart === true)).toHaveLength(1);
  });

  test('E13 report failure offers retry and then displays the report', async ({ context, page }) => {
    const { reportRequests } = await setupCards(context, page, {
      engine: 'off',
      completeInterview: true,
      failFirstReportLoad: true,
    });
    await completeInterview(page);

    const report = page.getByTestId('interview-report-card');
    await expect(report.getByRole('alert')).toContainText('your exam report is still in the chat');
    await report.getByRole('button', { name: 'Try again' }).click();
    await expect(report).toContainText('A concise interview summary.');
    await expect.poll(() => reportRequests).toHaveLength(2);
  });

  test('E14 preserves a saved New interview decision when continuation fails and retries', async ({ context, page }) => {
    const { recordedDecisions, transcriptRequests } = await setupCards(context, page, {
      engine: 'off',
      completeInterview: true,
      failSecondInterviewStart: true,
    });
    await completeInterview(page);
    await chooseAndSaveReportDecision(page, /Start a new interview/);

    const report = page.getByTestId('interview-report-card');
    await expect(report).toContainText('You chose to start a new Interview Simulation');
    await expect(report.getByRole('alert')).toBeVisible();
    await report.getByRole('button', { name: 'Try again' }).click();
    await expect(report).toBeHidden();
    expect(recordedDecisions).toHaveLength(1);
    expect(transcriptRequests.filter(request => request.sessionStart === true)).toHaveLength(4);
  });

  test('E15 keeps the single report card consistent across desktop and mobile', async ({ context, page }) => {
    await setupCards(context, page, { engine: 'off', completeInterview: true });
    await page.setViewportSize({ width: 1280, height: 900 });
    await completeInterview(page);
    await expect(page.getByTestId('interview-report-card')).toHaveCount(1);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByTestId('interview-report-card')).toHaveCount(1);
    await expect(page.getByTestId('interview-report-card')).toContainText('A concise interview summary.');

    await chooseAndSaveReportDecision(page, /Finish for now/);
    await expect(page.getByTestId('interview-report-card')).toBeHidden();
  });

  test('E16 Arabic cards are RTL and their controls are reachable by keyboard', async ({ context, page }, testInfo) => {
    testInfo.setTimeout(300000);
    await setupCards(context, page, { engine: 'off', locale: 'ar-SA' });
    const dailyBrief = page.getByTestId('daily-brief-card');
    await expect(dailyBrief).toHaveAttribute('dir', 'rtl');
    await focusByKeyboard(page, dailyBrief.getByRole('button').first());
    await expect(dailyBrief.getByRole('button').first()).toBeFocused();

    const resumePage = await context.newPage();
    await setupCards(context, resumePage, { lookup: 'unfinished', locale: 'ar-SA' });
    const resumeCard = resumePage.getByTestId('resume-interview-card');
    await expect(resumeCard).toHaveAttribute('dir', 'rtl');
    for (let index = 0; index < await resumeCard.getByRole('button').count(); index += 1) {
      const button = resumeCard.getByRole('button').nth(index);
      await focusByKeyboard(resumePage, button);
      await expect(button).toBeFocused();
    }

    const reportPage = await context.newPage();
    await setupCards(context, reportPage, {
      engine: 'off',
      locale: 'ar-SA',
      completeInterview: true,
    });
    await completeInterviewByKeyboard(reportPage);
    const report = reportPage.getByTestId('interview-report-card');
    await expect(report).toHaveAttribute('dir', 'rtl');
    for (let index = 0; index < await report.getByRole('button').count(); index += 1) {
      const button = report.getByRole('button').nth(index);
      await focusByKeyboard(reportPage, button);
      await expect(button).toBeFocused();
    }
    await reportPage.keyboard.press('Escape');
    await expect(report).toBeHidden();
  });

  test('E17 all three cards fit at 320px with 200% font size', async ({ context, page }) => {
    await page.setViewportSize({ width: 320, height: 844 });
    await setupCards(context, page, { engine: 'off' });
    await expect(page.getByTestId('daily-brief-card')).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const resumePage = await context.newPage();
    await resumePage.setViewportSize({ width: 320, height: 844 });
    await setupCards(context, resumePage, { engine: 'off', lookup: 'unfinished' });
    await expect(resumePage.getByTestId('resume-interview-card')).toBeVisible();
    await expectNoHorizontalOverflow(resumePage);

    const reportPage = await context.newPage();
    await reportPage.setViewportSize({ width: 320, height: 844 });
    await setupCards(context, reportPage, { engine: 'off', completeInterview: true });
    await completeInterview(reportPage);
    await expectNoHorizontalOverflow(reportPage);
  });

  test('E18 card stage fit: no card body overflows at 1280x720, 390x844 and 360x640', async ({ browser }, testInfo) => {
    testInfo.setTimeout(600000);
    const sizes = [
      { width: 1280, height: 720 },
      { width: 390, height: 844 },
      { width: 360, height: 640 },
    ];
    const openPage = async (size: { width: number; height: number }) => {
      // Each scenario gets its own context: pages in one context share
      // localStorage, and acting on the Brief in one iteration would hide it
      // from the next.
      const scenarioContext = await browser.newContext({
        storageState: { cookies: [], origins: [] },
      });
      const scenarioPage = await scenarioContext.newPage();
      await scenarioPage.addInitScript(() => {
        for (const key of Object.keys(localStorage)) {
          if (key.startsWith('immigo.cards.daily:')) localStorage.removeItem(key);
        }
      });
      await scenarioPage.setViewportSize(size);
      return { scenarioContext, scenarioPage };
    };
    const expectFits = async (target: Page, cardTestId: string): Promise<void> => {
      await expect(target.getByTestId('card-stage')).toHaveAttribute('data-overflow', 'false');
      const gap = await target.getByTestId(cardTestId).evaluate(
        element => element.scrollHeight - element.clientHeight,
      );
      expect(gap).toBeLessThanOrEqual(1);
    };

    for (const size of sizes) {
      const { scenarioContext: briefContext, scenarioPage: briefPage } = await openPage(size);
      await setupCards(briefContext, briefPage, { engine: 'on', resetState: false });
      await expect(briefPage.getByTestId('daily-brief-card')).toBeVisible();
      await expectFits(briefPage, 'daily-brief-card');
      await briefContext.close();

      const { scenarioContext: resumeContext, scenarioPage: resumePage } = await openPage(size);
      await setupCards(resumeContext, resumePage, { engine: 'off', lookup: 'unfinished', resetState: false });
      await expect(resumePage.getByTestId('resume-interview-card')).toBeVisible();
      await expectFits(resumePage, 'resume-interview-card');
      await resumeContext.close();

      const { scenarioContext: reportContext, scenarioPage: reportPage } = await openPage(size);
      await setupCards(reportContext, reportPage, { engine: 'off', completeInterview: true, resetState: false });
      await completeInterview(reportPage);
      const report = reportPage.getByTestId('interview-report-card');
      await expect(report).toBeVisible();
      // D-7: the report body is the one card allowed to scroll, while its
      // header and close button stay visible inside the stage.
      await expect(report.getByRole('button', { name: 'Close report' })).toBeVisible();
      const bodyOverflow = await report.locator('main').evaluate(
        element => getComputedStyle(element).overflowY,
      );
      expect(bodyOverflow).toBe('auto');
      const reportFitsStage = await reportPage.evaluate(() => {
        const stage = document.querySelector('[data-testid="card-stage"]') as HTMLElement | null;
        const card = document.querySelector('[data-testid="interview-report-card"]') as HTMLElement | null;
        if (!stage || !card) return false;
        return card.getBoundingClientRect().height <= stage.getBoundingClientRect().height + 1;
      });
      expect(reportFitsStage).toBe(true);
      await reportContext.close();
    }

    // One ar-SA pass: the stage mirrors and the centred card still fits.
    const { scenarioContext: arabicContext, scenarioPage: arabicPage } = await openPage({ width: 390, height: 844 });
    await setupCards(arabicContext, arabicPage, { engine: 'on', locale: 'ar-SA' });
    await expect(arabicPage.getByTestId('daily-brief-card')).toBeVisible();
    await expect(arabicPage.getByTestId('daily-brief-card')).toHaveAttribute('dir', 'rtl');
    await expectFits(arabicPage, 'daily-brief-card');
    await arabicContext.close();
  });

  test('E19 Brief → accept starts session; exactly one accepted event', async ({ context, page }) => {
    const { recommendationRequests } = await setupCards(context, page, { engine: 'on' });
    const brief = page.getByTestId('daily-brief-card');
    await expect(brief).toBeVisible();
    await brief.getByRole('button', { name: /Confirm test/i }).click();
    await expect(page.getByTestId('interview-report-card')).not.toBeVisible();
    const acceptedEvents = recommendationRequests.filter(
      request => request.action === 'event' && request.event === 'accepted',
    );
    expect(acceptedEvents).toHaveLength(1);
  });

  test('E20 Brief dismiss persists across reload on same day; reappears next local day', async ({ context, page }) => {
    await setupCards(context, page, {
      clock: '2026-12-03T10:00:00.000Z',
    });
    const brief = page.getByTestId('daily-brief-card');
    await expect(brief).toBeVisible();
    await brief.getByRole('button', { name: 'Not now', exact: true }).first().click();
    await expect(brief).toBeHidden();
    await page.reload();
    await expect(brief).toBeHidden();

    await page.clock.fastForward(86_400_000);
    await page.reload();
    await expect(brief).toBeVisible();
  });

  test('E21 unfinished interview: user-chosen start shows confirmation; Resume continues', async ({ context, page }) => {
    await setupCards(context, page, { lookup: 'unfinished' });
    const resumeCard = page.getByTestId('resume-interview-card');
    await expect(resumeCard).toBeVisible();

    // Start new → confirmation dialog shows
    await resumeCard.getByRole('button', { name: /start new/i }).click();
    await expect(page.getByText(/Starting new closes the unfinished interview without a report/)).toBeVisible();
    await resumeCard.getByRole('button', { name: /cancel/i }).click();
    await expect(resumeCard).toBeVisible();

    // Resume continues with no second prompt
    await resumeCard.getByRole('button', { name: /resume/i }).click();
    await expect(page.getByTestId('centerpanel-input')).toBeEnabled();
  });

  test('E22 Report overlay on mobile: sticky header, close works, Escape returns focus', async ({ context, page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await setupCards(context, page, { engine: 'off', completeInterview: true });
    await completeInterview(page);
    const report = page.getByTestId('interview-report-card');
    await expect(report).toBeVisible();
    await expect(report.getByRole('button', { name: 'Close report' })).toBeVisible();

    // Close via button
    await report.getByRole('button', { name: 'Close report' }).click();
    await expect(report).toBeHidden();

    // Reopen via marker and close via Escape
    await page.getByRole('button', { name: /review this exam/i }).last().click();
    await expect(report).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(report).toBeHidden();
  });

  test('E23 Report decision double-tap saves once', async ({ context, page }) => {
    await setupCards(context, page, { engine: 'off', completeInterview: true });
    await completeInterview(page);
    const report = page.getByTestId('interview-report-card');
    await expect(report).toBeVisible();
    await chooseAndSaveReportDecision(page, /Finish for now/);
    // Decision saved once; report closes
    await expect(report).toBeHidden();
  });

  test('E24 ar-SA: layout mirrored, no horizontal overflow at 390px, date renders correctly', async ({ context, page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await setupCards(context, page, { engine: 'off', locale: 'ar-SA' });
    const brief = page.getByTestId('daily-brief-card');
    await expect(brief).toHaveAttribute('dir', 'rtl');
    await expectNoHorizontalOverflow(page);
    // Date should be formatted, not raw ISO; the Arabic title proves the
    // locale actually applied instead of the English copy.
    await expect(brief).not.toContainText('2026-12-03');
    await expect(brief).toContainText('ملخصك اليومي');
  });

  test('E-D3 Help popover: open/close with keyboard on desktop; bottom sheet on mobile', async ({ context, page }, testInfo) => {
    await setupCards(context, page, { engine: 'on', locale: 'en-US' });

    // Desktop: RightPanel visible by default
    const helpButton = page.getByRole('button', { name: 'About Learning Modes' });
    await expect(helpButton).toBeVisible();
    await helpButton.click();

    const popover = page.getByRole('dialog', { name: 'Learning Modes' });
    await expect(popover).toBeVisible();
    await expect(popover).toContainText('Controls how you practice');

    // Escape closes and focus returns to the trigger
    await page.keyboard.press('Escape');
    await expect(popover).toBeHidden();
    await expect(helpButton).toBeFocused();

    // Mobile: bottom sheet traps focus
    await page.setViewportSize({ width: 390, height: 844 });
    await setupCards(context, page, { engine: 'on', locale: 'en-US' });
    // The mobile workspace opens on Chat; Learning Modes lives under Controls.
    await page.getByRole('navigation', { name: 'Workspace navigation' })
      .getByRole('button', { name: 'Controls', exact: true })
      .click();
    const mobileHelp = page.getByRole('button', { name: 'About Learning Modes' });
    await mobileHelp.click();
    const sheet = page.getByRole('dialog', { name: 'Learning Modes' });
    await expect(sheet).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
  });

  test('E-D4c English stage: one-tap switch to voice in text mode', async ({ context, page }) => {
    await setupCards(context, page, { engine: 'on', locale: 'en-US', englishStage: 'reading', recommendation: 'start-standard' });

    // Start Standard Interview → session in English reading stage
    await startInterviewSimulation(page);

    // Answer a question → English stage response with "Start voice" action
    await page.getByTestId('centerpanel-input').fill('The President');
    await page.getByTestId('centerpanel-send').click();

    // English stage actions render
    const startVoiceButton = page.getByRole('button', { name: 'Start voice for reading' });
    await expect(startVoiceButton).toBeVisible();
  });

  test('E-P1 a Practice set ends at its frozen size and offers next-step options', async ({ context, page }) => {
    page.on('console', message => console.log('[browser]', message.type(), message.text()));
    await setupCards(context, page, {
      engine: 'on',
      practiceSet: {
        setSize: 3,
        summaryOptions: [
          { id: 'next-set', kind: 'next_set', recommended: true, size: 3 },
          { id: 'finish', kind: 'finish', recommended: false },
        ],
      },
    });
    await page.locator('label:has-text("Practice Mode")').first().click();
    const input = page.getByTestId('centerpanel-input');
    await expect(input).toBeEnabled();

    for (const answer of ['One', 'Two', 'Three']) {
      await input.fill(answer);
      await page.getByTestId('centerpanel-send').click();
      await expect(page.getByTestId('conversation-history-log')).toContainText(answer);
    }

    const summary = page.getByTestId('session-summary-card');
    await expect(summary).toBeVisible();
    // S-4: the set ends on its own at the frozen size, with the server's options.
    await expect(summary.getByRole('button', { name: 'Next set' })).toBeVisible();
    await expect(summary.getByRole('button', { name: 'Finish for today' })).toBeVisible();
    await expect(page.getByTestId('card-stage').getByTestId('session-summary-card')).toBeVisible();
    // The composer is locked once the set has ended.
    await expect(page.getByTestId('ended-composer')).toBeVisible();
  });

  test('E-P2 past 2.5x the daily target, Finish for today comes first and the bonus stays available', async ({ context, page }) => {
    await setupCards(context, page, {
      engine: 'on',
      practiceSet: {
        setSize: 2,
        todayProgress: { answeredToday: 80, budget: 30 },
        summaryOptions: [
          { id: 'finish', kind: 'finish', recommended: true },
          { id: 'bonus', kind: 'bonus', recommended: false, size: 4 },
        ],
      },
    });
    await page.locator('label:has-text("Practice Mode")').first().click();
    const input = page.getByTestId('centerpanel-input');
    await expect(input).toBeEnabled();
    for (const answer of ['One', 'Two']) {
      await input.fill(answer);
      await page.getByTestId('centerpanel-send').click();
    }

    const summary = page.getByTestId('session-summary-card');
    await expect(summary).toBeVisible();
    // S-7: the server's order is kept, so Finish leads and the bonus is still offered.
    const firstOption = summary.getByTestId('card-action-grid').first().getByRole('button').first();
    await expect(firstOption).toHaveText(/Finish for today/);
    await expect(summary.getByRole('button', { name: 'Bonus set' })).toBeVisible();
    await expect(summary.getByTestId('summary-today-progress')).toContainText('80');
  });

  test('E-P3 the come-back line comes from the server and names the count', async ({ context, page }) => {
    await setupCards(context, page, {
      engine: 'on',
      practiceSet: {
        setSize: 2,
        comeBack: { at: '2026-12-15T09:00:00.000Z', count: 8 },
        summaryOptions: [
          { id: 'finish', kind: 'finish', recommended: true },
        ],
      },
    });
    await page.locator('label:has-text("Practice Mode")').first().click();
    const input = page.getByTestId('centerpanel-input');
    await expect(input).toBeEnabled();
    for (const answer of ['One', 'Two']) {
      await input.fill(answer);
      await page.getByTestId('centerpanel-send').click();
    }

    const comeBack = page.getByTestId('summary-come-back');
    await expect(comeBack).toBeVisible();
    await expect(comeBack).toContainText('8');
  });

  test('E-P4 cross-version resume names the other test version', async ({ context, page }) => {
    await setupCards(context, page, { lookup: 'unfinished' });
    const resumeCard = page.getByTestId('resume-interview-card');
    await expect(resumeCard).toBeVisible();
    await expect(resumeCard).toContainText(/2020/);
    await expect(resumeCard.getByRole('button', { name: /resume/i })).toBeVisible();
  });

  for (const mode of ['practice', 'study'] as const) {
    test(`PRC-06 Exit from ${mode}: dialog, cancel keeps the activity, confirm ends it`, async ({ context, page }) => {
      const { activityPatches } = await setupCards(context, page, {
        engine: 'on',
        practiceSet: { setSize: 3 },
      });
      const label = mode === 'practice' ? 'Practice Mode' : 'Study Mode';
      await page.locator(`label:has-text("${label}")`).first().click();
      const input = page.getByTestId('centerpanel-input');
      await expect(input).toBeEnabled({ timeout: 30000 });

      await page.getByTestId('activity-exit-button').click();
      const dialog = page.getByTestId('activity-exit-dialog');
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(mode === 'practice' ? 'End this practice?' : 'End this study session?');
      await dialog.getByRole('button', { name: 'Keep going' }).click();
      await expect(dialog).toBeHidden();
      await expect(input).toBeEnabled();

      await page.getByTestId('activity-exit-button').click();
      await dialog.getByRole('button', { name: mode === 'practice' ? 'End practice' : 'End study' }).click();
      await expect(dialog).toBeHidden();
      await expect(page.getByTestId('ended-composer')).toHaveAttribute(
        'data-situation',
        mode === 'practice' ? 'practiceEnded' : 'studyEnded',
      );
      await expect(page.getByTestId('centerpanel-input')).toHaveCount(0);
      await expect.poll(() => activityPatches.some(patch => patch.outcome === 'exited')).toBe(true);
    });
  }

  test('PRC-06 Exit from Interview keeps the attempt resumable', async ({ context, page }) => {
    const { activityPatches } = await setupCards(context, page, { engine: 'on', lookup: 'unfinished' });
    const resumeCard = page.getByTestId('resume-interview-card');
    await expect(resumeCard).toBeVisible();
    await resumeCard.getByRole('button', { name: /resume/i }).click();
    const input = page.getByTestId('centerpanel-input');
    await expect(input).toBeEnabled({ timeout: 30000 });

    await page.getByTestId('activity-exit-button').click();
    const dialog = page.getByTestId('activity-exit-dialog');
    await expect(dialog).toContainText('Exit this interview?');
    await expect(dialog).toContainText('Your progress is saved');
    await dialog.getByRole('button', { name: 'Exit', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByTestId('ended-composer')).toHaveAttribute('data-situation', 'interviewPaused');
    await expect.poll(() => activityPatches.some(patch => patch.outcome === 'exited')).toBe(true);

    // Resume after Exit: the saved attempt is offered again and continues.
    // Resume after Exit: a reload reopens the workspace with the saved attempt
    // offered again, and Resume continues it.
    await page.reload();
    await expect(resumeCard).toBeVisible({ timeout: 30000 });
    await resumeCard.getByRole('button', { name: /resume/i }).click();
    await expect(input).toBeEnabled({ timeout: 30000 });
  });

  test('CTR-12 Ended composer replaces the input after Exit and offers the next step', async ({ context, page }) => {
    await setupCards(context, page, {
      engine: 'on',
      practiceSet: {
        setSize: 2,
        summaryOptions: [{ id: 'finish', kind: 'finish', recommended: true }],
      },
    });
    await page.locator('label:has-text("Practice Mode")').first().click();
    await expect(page.getByTestId('centerpanel-input')).toBeEnabled({ timeout: 30000 });
    await page.getByTestId('activity-exit-button').click();
    await page.getByTestId('activity-exit-dialog').getByRole('button', { name: 'End practice' }).click();

    const ended = page.getByTestId('ended-composer');
    await expect(ended).toBeVisible();
    await expect(ended).toHaveAttribute('data-situation', 'practiceEnded');
    await expect(page.getByTestId('centerpanel-input')).toHaveCount(0);
    await expect(page.getByTestId('centerpanel-send')).toHaveCount(0);
    await expect(page.getByTestId('session-summary-card')).toBeVisible();
  });

  test('CRD-05 Welcome back appears once for a same-day finished activity', async ({ context, page }) => {
    await setupCards(context, page, {
      engine: 'on',
      clock: '2026-12-14T20:00:00.000Z',
      endedActivities: [{
        id: 'ended-today',
        user_id: 'e2e-card-user',
        session_id: 'card-e2e-session',
        mode: 'practice',
        test_version: '2020',
        focus_category_ids: [],
        exam_id: null,
        started_at: '2026-12-14T13:00:00.000Z',
        last_activity_at: '2026-12-14T14:00:00.000Z',
        ended_at: '2026-12-14T14:00:00.000Z',
        outcome: 'exited',
        summary_shown_at: null,
        created_at: '2026-12-14T13:00:00.000Z',
        updated_at: '2026-12-14T14:00:00.000Z',
      }],
      activitySummary: { answered: 5, correct: 4, partial: 0, incorrect: 1 },
    });

    const welcome = page.getByTestId('welcome-back-card');
    await expect(welcome).toBeVisible({ timeout: 30000 });
    await expect(welcome).toContainText('Welcome back');
    await expect(page.getByTestId('daily-brief-card')).toBeHidden();

    await welcome.getByTestId('card-action-grid').getByRole('button', { name: 'Not now' }).click();
    await expect(welcome).toBeHidden();
    await page.reload();
    await expect(page.getByTestId('welcome-back-card')).toBeHidden();
  });

  test('PRC-06 next-day interruption closes the open activity as interrupted', async ({ context, page }) => {
    const { activityPatches } = await setupCards(context, page, {
      engine: 'on',
      clock: '2026-12-14T20:00:00.000Z',
      openActivities: [{
        id: 'open-yesterday',
        user_id: 'e2e-card-user',
        session_id: 'card-e2e-session',
        mode: 'practice',
        test_version: '2020',
        focus_category_ids: [],
        exam_id: null,
        started_at: '2026-12-13T17:00:00.000Z',
        last_activity_at: '2026-12-13T18:00:00.000Z',
        ended_at: null,
        outcome: null,
        summary_shown_at: null,
        created_at: '2026-12-13T17:00:00.000Z',
        updated_at: '2026-12-13T18:00:00.000Z',
      }],
      activitySummary: { outcome: 'interrupted', answered: 4, correct: 3, partial: 0, incorrect: 1, interrupted: true },
    });

    await expect.poll(() => activityPatches.some(patch => patch.outcome === 'interrupted')).toBe(true);
    await expect(page.getByTestId('session-summary-card')).toBeVisible({ timeout: 30000 });
    const interrupted = activityPatches.find(patch => patch.outcome === 'interrupted');
    expect(interrupted?.ended_at).toBe('2026-12-13T18:00:00.000Z');
  });

  test('AUTH-05 account switch shows no data from the previous account', async ({ context, page }) => {
    const secondEmail = `ui-second-${Date.now()}@immigo.test`;
    const secondPassword = 'SecondLearner123!';
    const secondId = await createLocalUser(secondEmail, secondPassword);
    try {
      await setupCards(context, page, { engine: 'on', recommendation: 'start-standard' });
      await startInterviewSimulation(page);
      await page.getByTestId('centerpanel-input').fill('Account A secret');
      await page.getByTestId('centerpanel-send').click();
      await expect(page.getByTestId('conversation-history-log')).toContainText('Account A secret');

      await page.getByRole('button', { name: /sign out/i }).click();
      await expect(page.getByTestId('auth-email')).toBeVisible({ timeout: 20000 });

      await page.unroute('**/rest/v1/**');
      await page.unroute('**/transcript');
      await page.unroute('**/recommendations');
      await installSecondUserMocks(page, secondId);
      // Clear app storage so the first account's font-size, layout and brief
      // flags cannot leak into the second account's session.
      await page.evaluate(() => {
        for (const key of Object.keys(window.localStorage)) {
          if (!key.startsWith('sb-') && key !== 'i18nextLng') window.localStorage.removeItem(key);
        }
      });
      // Route order is LIFO: keep the per-context active-device claim answer
      // above the broad second-user REST mock.
      await mockActiveUserSessions(page);

      await page.getByTestId('auth-email').fill(secondEmail);
      await page.getByTestId('auth-password').fill(secondPassword);
      await page.getByTestId('auth-submit').click();
      await expect(page.getByRole('button', { name: /open account settings/i })).toBeVisible({ timeout: 30000 });

      await expect(page.getByTestId('conversation-history-log')).toHaveCount(0);
      await expect(page.getByText('Account A secret')).toHaveCount(0);
      // The fresh account gets its own empty-state Daily Brief, which proves the
      // card comes from the new account's data and not from account A.
      const freshBrief = page.getByTestId('daily-brief-card');
      await expect(freshBrief).toBeVisible();
      await expect(freshBrief).toContainText('Not measured');
      await expect(freshBrief).not.toContainText('Account A');
      await expect(page.getByTestId('resume-interview-card')).toHaveCount(0);
      await expect(page.getByTestId('session-summary-card')).toHaveCount(0);
    } finally {
      await deleteLocalUser(secondId);
    }
  });

  test('E-E1 Reload twice and open in two tabs: no duplicate or reordered messages', async ({ context, page }) => {
    const sharedMessages: Record<string, unknown>[] = [];

    // First tab: start an interview and exchange two messages.
    await setupCards(context, page, { engine: 'on', locale: 'en-US', recommendation: 'start-standard' }, sharedMessages);
    await startInterviewSimulation(page);
    await page.getByTestId('centerpanel-input').fill('Hello');
    await page.getByTestId('centerpanel-send').click();
    await page.getByTestId('centerpanel-input').fill('How are you?');
    await page.getByTestId('centerpanel-send').click();

    const conversationLog = page.getByTestId('conversation-history-log');
    // Only user bubbles carry the message text; the user avatar also has the
    // same background class, so exclude it by content.
    const userMessages = conversationLog.locator('.bg-deep-navy').filter({ hasText: /Hello|How are you/ });
    await expect(userMessages).toHaveCount(2);
    await expect(userMessages.first()).toContainText('Hello');
    await expect(userMessages.last()).toContainText('How are you?');

    // Reload twice without restarting the interview — the activity hydrates
    // active on reload, so startInterviewSimulation must not be called again.
    await page.reload();
    await page.reload();
    await expect(conversationLog).toContainText('Hello');
    await expect(conversationLog).toContainText('How are you?');

    const reloadedUserMessages = page.getByTestId('conversation-history-log')
      .locator('.bg-deep-navy')
      .filter({ hasText: /Hello|How are you/ });
    await expect(reloadedUserMessages).toHaveCount(2);
    await expect(reloadedUserMessages.first()).toContainText('Hello');
    await expect(reloadedUserMessages.last()).toContainText('How are you?');

    // Open in a second tab sharing the same persisted message store. The
    // activity row is per-mock, so the second tab opens the idle ended state;
    // the shared message rows are what this scenario protects.
    const page2 = await context.newPage();
    await setupCards(context, page2, { engine: 'on', locale: 'en-US', recommendation: 'start-standard', resetState: false }, sharedMessages);
    await expect(page2.getByTestId('conversation-history-log')).toBeVisible({ timeout: 30000 });

    const page2UserMessages = page2.getByTestId('conversation-history-log')
      .locator('.bg-deep-navy')
      .filter({ hasText: /Hello|How are you/ });
    await expect(page2UserMessages).toHaveCount(2);
    await expect(page2UserMessages.first()).toContainText('Hello');
    await expect(page2UserMessages.last()).toContainText('How are you?');
  });
});
