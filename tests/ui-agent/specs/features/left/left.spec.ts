import { test, expect } from '../../../fixtures/uiTest';
import { openSubsection } from '../../../fixtures/uiActions';
import { getAdminClient } from '../../../seed/seedPersona';

test.describe('feature: left panel', () => {
  test.describe('LFT-02 activity calendar', () => {
    test.describe('P10 very active', () => {
      test.use({ persona: 'P10-very-active' });

      test('LFT-02 marks seeded active days and shows the streak', async ({ page, uiSession }) => {
        await openSubsection(page, 'left.progress');
        const grid = page.getByTestId('activity-calendar-grid');
        await expect(grid).toBeVisible({ timeout: 30000 });

        const db = getAdminClient();
        const { data, error } = await db
          .from('graded_answers')
          .select('created_at')
          .eq('user_id', uiSession.seeded.userId);
        expect(error).toBeNull();
        const dateKey = (iso: string) => new Intl.DateTimeFormat('en-CA', {
          timeZone: 'America/New_York',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).format(new Date(iso));
        const activeDates = new Set(
          (data ?? [])
            .map((row) => dateKey(String(row.created_at)))
            .filter((date) => date >= '2026-12-07' && date <= '2026-12-14'),
        );
        expect(activeDates.size).toBeGreaterThan(0);

        const marked = grid.locator('[data-intensity]:not([data-intensity="0"])');
        await expect(marked).toHaveCount(activeDates.size);

        const streak = page.getByTestId('activity-streak');
        await expect(streak).toBeVisible();
        await expect(streak).toContainText(/14-day streak/i);
      });
    });

    test.describe('P01 new learner', () => {
      test.use({ persona: 'P01-new' });

      test('LFT-02 shows the empty calendar state with no history', async ({ page }) => {
        // Escape on step 1 skips onboarding to reach the workspace.
        await expect(page.locator('[data-onboarding-step]')).toBeVisible({ timeout: 20000 });
        await page.keyboard.press('Escape');
        await expect(page.locator('[data-onboarding-step]')).toHaveCount(0, { timeout: 15000 });
        await openSubsection(page, 'left.progress');
        await expect(page.getByTestId('activity-empty')).toBeVisible({ timeout: 30000 });
        await expect(page.getByTestId('activity-calendar-grid')).toHaveCount(0);
      });
    });
  });

  test.describe('LFT-03 question mastery', () => {
    test.use({ persona: 'P03-struggling' });

    test('LFT-03 shows totals, due, weakest and the degraded and empty states', async ({ page, uiSession }) => {
      await openSubsection(page, 'left.questionMastery');
      const section = page.getByTestId('mastery-section');
      await expect(section).toBeVisible({ timeout: 30000 });
      await expect(page.getByTestId('mastery-totals')).toBeVisible();

      const categories = uiSession.mocks?.expectation.plan.categories ?? [];
      expect(categories.length).toBeGreaterThan(0);
      const totalSeen = categories.reduce((sum, row) => sum + row.seen, 0);
      const totalPool = categories.reduce((sum, row) => sum + row.poolSize, 0)
        || (uiSession.mocks?.expectation.plan.coverage?.poolSize ?? 0);
      await expect(page.getByTestId('mastery-totals')).toContainText(`${totalSeen} / ${totalPool}`);

      const toggle = page.getByTestId('coverage-details-toggle');
      if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await expect(section.locator('li[data-testid^="mastery-category-"]')).toHaveCount(categories.length);
      await expect(page.getByTestId('mastery-weakest-marker')).toHaveCount(1);
      const dueCategories = categories.filter((row) => row.dueCount > 0).length;
      await expect(page.getByTestId('mastery-due-badge')).toHaveCount(dueCategories);

      // Degraded plan shape.
      const mocks = uiSession.mocks;
      expect(mocks).toBeTruthy();
      mocks!.forceDegraded = true;
      await page.reload();
      await openSubsection(page, 'left.questionMastery');
      await expect(page.getByTestId('mastery-degraded-note')).toBeVisible({ timeout: 30000 });

      // Forced recommendations failure: the engine-off empty state.
      await page.route('**/recommendations', async (route) => {
        await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'forced failure' }) });
      });
      await page.reload();
      await openSubsection(page, 'left.questionMastery');
      const empty = page.getByTestId('mastery-empty-message');
      await expect(empty).toBeVisible({ timeout: 30000 });
      await expect(empty).not.toHaveText(/^\s*$/);
    });
  });

  test.describe('LFT-04 coverage details toggle', () => {
    test.use({ persona: 'P04-final-week' });

    test('LFT-04 toggles with mouse and keyboard and keeps seeded counts', async ({ page, uiSession }) => {
      await openSubsection(page, 'left.questionMastery');
      const toggle = page.getByTestId('coverage-details-toggle');
      await expect(toggle).toBeVisible({ timeout: 30000 });

      if (await toggle.getAttribute('aria-expanded') === 'true') {
        await toggle.click();
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      }
      await toggle.focus();
      await page.keyboard.press('Enter');
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await expect(page.locator('#coverage-focus-details')).toBeVisible();

      const categories = uiSession.mocks?.expectation.plan.categories ?? [];
      expect(categories.length).toBeGreaterThan(0);
      await expect(page.locator('li[data-testid^="mastery-category-"]')).toHaveCount(categories.length);
      const totalSeen = categories.reduce((sum, row) => sum + row.seen, 0);
      const totalPool = categories.reduce((sum, row) => sum + row.poolSize, 0)
        || (uiSession.mocks?.expectation.plan.coverage?.poolSize ?? 0);
      await expect(page.getByTestId('mastery-totals')).toContainText(`${totalSeen} / ${totalPool}`);

      await page.keyboard.press('Space');
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await expect(page.locator('#coverage-focus-details')).toHaveCount(0);
    });
  });


  test.describe('LFT-05 daily reports archive', () => {
    test.use({ persona: 'P04-final-week' });

    test('LFT-05 opens the latest archive report and prints from the archive and daily brief viewers', async ({ page, uiSession }) => {
      const db = getAdminClient();
      const { data } = await db
        .from('daily_progress_reports')
        .select('date, report_markdown')
        .eq('user_id', uiSession.seeded.userId)
        .order('date', { ascending: false })
        .limit(1);
      const latest = data?.[0];
      expect(latest?.date).toBeTruthy();
      expect(latest?.report_markdown).toContain('Daily progress for');

      await openSubsection(page, 'left.dailyReports');
      const archive = page.getByTestId('panel-subsection-left.dailyReports');
      const latestItem = archive.locator('ul > li').first();
      await expect(latestItem).toBeVisible({ timeout: 30000 });
      await expect(latestItem).toContainText('Final');

      // The archive row print control opens the printable document.
      const rowPrint = latestItem.locator('button').last();
      const rowPopupPromise = page.waitForEvent('popup');
      await rowPrint.click();
      const rowPopup = await rowPopupPromise;
      await rowPopup.waitForLoadState('domcontentloaded');
      expect(await rowPopup.locator('body').innerText()).toContain(latest!.report_markdown);
      await rowPopup.close();

      // Opening the latest archive row shows the report and its print button.
      await latestItem.locator('button').first().click();
      let dialog = page.getByRole('dialog', { name: /progress report/i });
      await expect(dialog).toBeVisible({ timeout: 15000 });
      await expect(dialog.getByTestId('report-markdown')).toContainText(latest!.report_markdown);
      await expect(dialog.getByRole('button', { name: /print \/ save as pdf/i })).toBeVisible();
      await dialog.getByRole('button', { name: /^close$/i }).click();
      await expect(dialog).toBeHidden({ timeout: 10000 });

      // The App-level viewer opened from the Daily Brief must print too.
      const brief = page.getByTestId('daily-brief-card');
      await expect(brief).toBeVisible({ timeout: 30000 });
      const yesterdayReport = brief.getByRole('button', { name: /yesterday's report/i });
      await expect(yesterdayReport).toBeVisible();
      await yesterdayReport.click();
      dialog = page.getByRole('dialog', { name: /progress report/i });
      await expect(dialog).toBeVisible({ timeout: 15000 });
      await expect(dialog.getByTestId('report-markdown')).toContainText('Daily progress for');
      const appPopupPromise = page.waitForEvent('popup');
      await dialog.getByRole('button', { name: /print \/ save as pdf/i }).click();
      const appPopup = await appPopupPromise;
      await appPopup.waitForLoadState('domcontentloaded');
      expect(await appPopup.locator('body').innerText()).toContain('Daily progress for');
      await appPopup.close();
    });
  });


  test.describe('LFT-06 study bank and official media', () => {
    test.use({ persona: 'P02-day0' });

    test('LFT-06 lists study materials and opens links in a noopener tab', async ({ page }) => {
      const knowledgeBank = page.getByTestId('panel-section-left.knowledgeBank');
      await expect(knowledgeBank).toBeVisible({ timeout: 30000 });
      if (await knowledgeBank.getAttribute('data-open') === 'false') {
        await knowledgeBank.getByRole('button').first().click();
      }
      await openSubsection(page, 'left.studyBank');
      await openSubsection(page, 'left.officialMedia');
      const study = page.getByTestId('panel-subsection-left.studyBank');
      await expect(study).toBeVisible({ timeout: 30000 });
      const studyLinks = study.getByRole('link');
      await expect(studyLinks).toHaveCount(3);
      for (let index = 0; index < 3; index += 1) {
        const link = studyLinks.nth(index);
        await expect(link).toBeVisible();
        await expect(link).toHaveAttribute('href', /^https:\/\/(www\.)?uscis\.gov\//);
        await expect(link).toHaveAttribute('target', '_blank');
        await expect(link).toHaveAttribute('rel', /noopener/);
        await expect(link).toHaveAttribute('rel', /noreferrer/);
      }
      const media = page.getByTestId('panel-subsection-left.officialMedia');
      await expect(media).toBeVisible();
      const mediaLinks = media.getByRole('link');
      await expect(mediaLinks).toHaveCount(3);
      for (let index = 0; index < 3; index += 1) {
        const link = mediaLinks.nth(index);
        await expect(link).toBeVisible();
        await expect(link).toHaveAttribute('href', /^https:\/\/(www\.)?uscis\.gov\//);
        await expect(link).toHaveAttribute('target', '_blank');
        await expect(link).toHaveAttribute('rel', /noopener/);
      }

      const popupPromise = page.waitForEvent('popup');
      await studyLinks.first().click();
      const popup = await popupPromise;
      await popup.close();
    });
  });

  test.describe('LFT-07 panel layout persistence', () => {
    test.use({ persona: 'P02-day0' });

    test('LFT-07 collapsed section stays collapsed after reload via workspace_layout', async ({ page, uiSession }) => {
      const db = getAdminClient();
      const subsection = page.getByTestId('panel-subsection-left.sessionAnalytics');
      await expect(subsection).toBeVisible({ timeout: 30000 });
      if (await subsection.getAttribute('data-open') === 'false') {
        await subsection.getByRole('button').first().click();
      }
      await expect(subsection).toHaveAttribute('data-open', 'true');
      await subsection.getByRole('button').first().click();
      await expect(subsection).toHaveAttribute('data-open', 'false');

      await expect.poll(async () => {
        const { data } = await db
          .from('user_settings')
          .select('workspace_layout')
          .eq('user_id', uiSession.seeded.userId)
          .maybeSingle();
        const raw = data?.workspace_layout;
        const layout = typeof raw === 'string'
          ? JSON.parse(raw) as { desktop?: Record<string, boolean> }
          : raw as { desktop?: Record<string, boolean> } | null;
        return layout?.desktop?.['left.sessionAnalytics'] ?? null;
      }, { timeout: 15000 }).toBe(false);

      await page.reload();
      const reloaded = page.getByTestId('panel-subsection-left.sessionAnalytics');
      await expect(reloaded).toBeVisible({ timeout: 30000 });
      await expect(reloaded).toHaveAttribute('data-open', 'false');
      await expect(reloaded.getByRole('button').first()).toHaveAttribute('aria-expanded', 'false');
      await reloaded.getByRole('button').first().click();
      await expect(reloaded).toHaveAttribute('data-open', 'true');
    });
  });

  test.describe('LFT-08 removed saved-focus copy', () => {
    test.use({ persona: 'P02-day0' });

    test('LFT-08 left panel has no saved-focus block', async ({ page }) => {
      const left = page.locator('aside').filter({ hasText: /Performance/i }).first();
      await expect(left).toBeVisible({ timeout: 30000 });
      await expect(left).not.toContainText(/saved focus/i);
      await expect(page.getByText(/saved focus/i)).toHaveCount(0);
    });
  });
});
