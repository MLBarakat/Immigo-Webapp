import { test, expect, FROZEN_NOW } from '../../fixtures/uiTest';
import {
  dismissWelcomeBack,
  sendTextAnswer,
  startPracticeMode,
  startStandardInterview,
  translate,
} from '../../fixtures/uiActions';
import { expectCardFitsViewport, expectCenteredIn, expectStageBlurOnChatOnly } from '../../fixtures/layoutAssertions';
import { getAdminClient } from '../../seed/seedPersona';

test.describe('smoke: cards and activities', () => {
  test.describe('P05 returning after 6-day gap', () => {
    test.use({ persona: 'P05-returning' });

    test('CRD-01 card stage: blur on chat layer only, card sharp, scrim present', async ({ page, uiSession }) => {
      const card = page.getByTestId('welcome-back-card');
      await expect(card).toBeVisible({ timeout: 30000 });
      const primary = uiSession.mocks?.expectation.plan.primary;
      expect(primary).toBeTruthy();
      const stage = page.getByTestId('card-stage');
      await expect(stage).toBeVisible();
      const mode = await stage.getAttribute('data-mode');
      expect(['center', 'fill']).toContain(mode);
      await expect(page.getByTestId('card-stage-card')).toBeVisible();
      await expectCenteredIn(page.getByTestId('card-stage-card'), stage);
      if (mode === 'center') {
        await expectStageBlurOnChatOnly(page);
      } else {
        const cardFilter = await page.getByTestId('card-stage-card').evaluate((el) => getComputedStyle(el).filter);
        expect(cardFilter === 'none' || cardFilter === '').toBe(true);
      }
    });

    test('CRD-02 card fits viewport without scrolling at desktop and mobile', async ({ page }) => {
      await expect(page.getByTestId('welcome-back-card')).toBeVisible({ timeout: 30000 });
      const card = page.getByTestId('card-stage-card');
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.waitForTimeout(250);
      await expectCardFitsViewport(card, 'desktop 1280x720');
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(250);
      await expectCardFitsViewport(card, 'mobile 390x844');
    });

    test('CRD-05 returning learner gets WelcomeBack gap card once, no Daily Brief or Resume', async ({ page, uiSession }) => {
      const card = page.getByTestId('welcome-back-card');
      await expect(card).toBeVisible({ timeout: 30000 });
      const primary = uiSession.mocks?.expectation.plan.primary;
      expect(primary).toBeTruthy();
      // Gap copy: subtitle + reassurance note.
      await expect(
        page.getByText(translate('workspace.cards.welcomeBackGapSubtitle', { count: 6 })),
      ).toBeVisible();
      await expect(
        page.getByText(translate('workspace.cards.welcomeGapGoal', { target: 20 })),
      ).toBeVisible();
      // No today stats, no Open today's report.
      await expect(page.getByTestId('welcome-today')).toHaveCount(0);
      await expect(page.getByRole('button', { name: /Open today/ })).toHaveCount(0);
      // Goal ring: answered / target.
      await expect(page.getByRole('img', { name: / \/ 20$/ })).toBeVisible();
      await expect(page.getByText(new RegExp(translate('workspace.cards.welcomeGoal', { answered: '\\d+', target: 20 })))).toBeVisible();
      // Due line and recommended step present.
      await expect(page.getByText(/due for review|questions due/)).toBeVisible();
      await expect(page.getByTestId('recommended-next-step')).toBeVisible();
      // Resume and Daily Brief absent.
      await expect(page.getByTestId('resume-interview-card')).toHaveCount(0);
      await expect(page.getByTestId('daily-brief-card')).toHaveCount(0);

      // Dismiss via action-grid Not now; card gone.
      await dismissWelcomeBack(page);
      await expect(page.getByTestId('welcome-back-card')).toHaveCount(0);
      await expect(page.getByTestId('daily-brief-card')).toHaveCount(0);

      // Reload: both cards absent, recommended step still visible.
      await page.reload();
      await expect(page.getByRole('button', { name: /open account settings/i })).toBeVisible({ timeout: 30000 });
      await expect(page.getByTestId('welcome-back-card')).toHaveCount(0);
      await expect(page.getByTestId('daily-brief-card')).toHaveCount(0);
      await expect(page.getByTestId('recommended-next-step')).toBeVisible({ timeout: 30000 });
    });

    test('CRD-05 next account-local day: gap card can reappear after dismissal', async ({ page }) => {
      // Advance the clock one account-local day (2026-12-15 in America/New_York).
      await page.clock.setFixedTime(new Date(FROZEN_NOW.getTime() + 86_400_000));
      await page.reload();
      await expect(page.getByRole('button', { name: /open account settings/i })).toBeVisible({ timeout: 30000 });
      // The gap card may reappear on a later account-local day while still away.
      const card = page.getByTestId('welcome-back-card');
      if (await card.isVisible().catch(() => false)) {
        await expect(
          page.getByText(translate('workspace.cards.welcomeBackGapSubtitle', { count: 7 })),
        ).toBeVisible();
        await expect(page.getByTestId('daily-brief-card')).toHaveCount(0);
      } else {
        // If not re-shown this run, Daily Brief must also be absent (superseded carry-over).
        await expect(page.getByTestId('welcome-back-card')).toHaveCount(0);
        await expect(page.getByTestId('daily-brief-card')).toHaveCount(0);
      }
    });
  });

  test.describe('P07 paused interview', () => {
    test.use({ persona: 'P07-interview-paused' });

    test('CRD-06 resume interview card resumes at saved index', async ({ page, uiSession }) => {
      const card = page.getByTestId('resume-interview-card');
      await expect(card).toBeVisible({ timeout: 30000 });
      const db = getAdminClient();
      const { data } = await db
        .from('mock_exams')
        .select('current_index')
        .eq('user_id', uiSession.seeded.userId)
        .order('created_at', { ascending: false })
        .limit(1);
      const currentIndex = Number(data?.[0]?.current_index ?? 0);
      expect(currentIndex).toBeGreaterThan(0);
      await expect(card).toContainText(new RegExp(`${currentIndex}\s*answered`));

      await card.getByRole('button', { name: /resume/i }).click();
      await expect(page.getByTestId('centerpanel-input')).toBeEnabled({ timeout: 30000 });
      await expect(page.getByTestId('standard-interview-timer')).toBeVisible();
    });
  });

  test.describe('P08 completed exam', () => {
    test.use({ persona: 'P08-interview-done' });

    test('CRD-08 mock exam review marker opens interview report card', async ({ page, uiSession }) => {
      const brief = page.getByTestId('daily-brief-card');
      const marker = page.getByTestId('mock-exam-review-card');
      await expect(brief.or(marker).first()).toBeVisible({ timeout: 30000 });
      if (await brief.isVisible().catch(() => false)) {
        await brief.getByTestId('card-action-grid').getByRole('button', { name: /not now/i }).click();
        await expect(brief).toHaveCount(0);
      }
      await expect(marker).toBeVisible({ timeout: 30000 });
      const review = uiSession.mocks?.examReview;
      expect(review).toBeTruthy();
      const civics = review!.scorecard.civics as { correct: number; total: number };

      await marker.getByRole('button').first().click();
      const report = page.getByTestId('interview-report-card');
      await expect(report).toBeVisible({ timeout: 20000 });
      await expect(report).toHaveClass(/overscroll-contain/);
      await expect(report).toContainText(String(civics.correct));
      if (civics.total > 0) {
        await expect(report).toContainText(new RegExp(`${civics.correct}\\s*(/|of|out of)\\s*${civics.total}`));
      }
    });
  });

  test.describe('P02 day 0', () => {
    test.use({ persona: 'P02-day0' });

    test('INT-01 standard interview starts with timer visible and ticking', async ({ page, uiSession }) => {
      await startStandardInterview(page);
      await sendTextAnswer(page, 'I am ready for the interview.');
      const timer = page.getByTestId('standard-interview-timer');
      await expect(timer).toBeVisible({ timeout: 20000 });
      const first = (await timer.innerText()).trim();
      await page.clock.setFixedTime(new Date(FROZEN_NOW.getTime() + 5000));
      await expect.poll(async () => (await timer.innerText()).trim(), { timeout: 15000 }).not.toBe(first);
      await expect(page.getByTestId('activity-exit-button')).toBeVisible();

      const db = getAdminClient();
      await expect.poll(async () => {
        const { data } = await db
          .from('learning_activities')
          .select('mode')
          .eq('user_id', uiSession.seeded.userId)
          .is('ended_at', null)
          .limit(1);
        return data?.[0]?.mode ?? null;
      }, { timeout: 15000 }).toBe('standard');
    });
  });
});

test.describe('smoke: practice session and summary', () => {
  test('PRC-01 practice set ends at engine set size and shows session summary', async ({ page, uiSession }) => {
    const setPlan = uiSession.mocks?.expectedSetPlan;
    expect(setPlan).toBeTruthy();
    const size = setPlan!.size;

    await startPracticeMode(page);
    const summary = page.getByTestId('session-summary-card');
    for (let i = 1; i <= size; i += 1) {
      await sendTextAnswer(page, `Practice answer ${i}`);
      if (i < size) {
        await expect(page.getByTestId('centerpanel-input')).toBeEnabled({ timeout: 20000 });
      }
    }
    await expect(summary).toBeVisible({ timeout: 30000 });
  });

  test('CRD-10 session summary shows engine set plan, today progress, come back and tomorrow', async ({ page, uiSession }) => {
    const setPlan = uiSession.mocks?.expectedSetPlan;
    expect(setPlan).toBeTruthy();
    const size = setPlan!.size;
    await startPracticeMode(page);
    for (let i = 1; i <= size; i += 1) {
      await sendTextAnswer(page, `Summary answer ${i}`);
      if (i < size) {
        await expect(page.getByTestId('centerpanel-input')).toBeEnabled({ timeout: 20000 });
      }
    }
    await expect(page.getByTestId('session-summary-card')).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('summary-set-plan')).toContainText(String(size));
    await expect(page.getByTestId('summary-today-progress')).toBeVisible();
    if (uiSession.mocks?.expectation.comeBack) {
      await expect(page.getByTestId('summary-come-back')).toBeVisible();
    }
    await expect(page.getByTestId('summary-tomorrow')).toBeVisible();
    await expect(page.getByTestId('summary-recommended')).toBeVisible();
  });
});
