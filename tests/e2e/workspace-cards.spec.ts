import { expect, test, type BrowserContext, type Page, type Route } from '@playwright/test';
import { ensureAuthenticated } from './fixtures/auth';

type LookupMode = 'empty' | 'unfinished' | 'error';
type EngineMode = 'on' | 'off';

const unfinishedInterview = {
  id: 'card-e2e-exam',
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
  } = {},
): Promise<{ recommendationRequests: Record<string, unknown>[]; welcomeDates: string[]; transcriptRequests: Record<string, unknown>[] }> {
  const lookup = options.lookup ?? 'empty';
  const engine = options.engine ?? 'on';
  const timezone = options.timezone ?? 'UTC';
  const recommendationRequests: Record<string, unknown>[] = [];
  const welcomeDates: string[] = [];
  const transcriptRequests: Record<string, unknown>[] = [];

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
        plan: {
          engineVersion: 'e2e',
          generatedAt: '2026-11-29T12:00:00.000Z',
          degraded: false,
          degradedReasons: [],
          primary: {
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
    if (table === 'profiles') {
      await route.fulfill({
        status: 200,
        json: { id: 'e2e-card-user', full_name: 'Card Test Learner', language: 'en' },
      });
      return;
    }
    if (table === 'user_settings') {
      await route.fulfill({
        status: 200,
        json: {
          user_id: 'e2e-card-user',
          onboarding_status: 'completed',
          account_timezone: timezone,
          preferred_mode: 'practice',
          question_bank_test_version: '2020',
          theme: 'light',
          language: 'en',
          font_size: 'medium',
        },
      });
      return;
    }
    if (table === 'mock_exams') {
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
    await route.fulfill({ status: 200, json: [] });
  });

  await ensureAuthenticated(context, page);
  return { recommendationRequests, welcomeDates, transcriptRequests };
}

test.describe('F-19 workspace cards', () => {
  test('E1 returning learner sees one Daily Brief without a chat message', async ({ context, page }) => {
    const { recommendationRequests } = await setupCards(context, page);
    const brief = page.getByTestId('daily-brief-card');

    await expect(brief).toBeVisible();
    await expect(brief).toContainText('A short daily note.');
    await expect(page.getByTestId('conversation-history-log')).toHaveText('');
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
      clock: '2026-11-30T04:59:30.000Z',
    });
    await expect(page.getByTestId('daily-brief-card')).toBeVisible();
    await expect.poll(() => welcomeDates).toContain('2026-11-29');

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
    await expect(brief.getByRole('button', { name: /start a standard interview/i })).toBeVisible();
  });

  test('E5 unfinished interview takes precedence and does not add a chat message', async ({ context, page }) => {
    await setupCards(context, page, { lookup: 'unfinished' });
    await expect(page.getByTestId('resume-interview-card')).toBeVisible();
    await expect(page.getByTestId('daily-brief-card')).toBeHidden();
    await expect(page.getByTestId('conversation-history-log')).toHaveText('');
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
});
