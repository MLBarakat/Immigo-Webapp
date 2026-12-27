import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * Phase 5b dev-only UI gallery (plan §9.1, §9.4, UI-VISUAL-01).
 *
 * The gallery renders shared components from their real source for
 * component-level screenshots and reference shots. It is dev-only: it is not
 * an entry of the production build and is excluded from coverage.
 */

const root = resolve(__dirname, '../..');
const htmlPath = resolve(root, 'gallery.html');
const appPath = resolve(root, 'src/gallery/GalleryApp.tsx');
const mainPath = resolve(root, 'src/gallery/main.tsx');
const viteConfigPath = resolve(root, 'vite.config.ts');
const docPath = resolve(root, 'docs/ui-spec/07-visual-qa.md');
const visualGateTestPath = resolve(root, 'tests/governance/ui-visual-gate.test.ts');

const app = readFileSync(appPath, 'utf8');
const html = readFileSync(htmlPath, 'utf8');
const viteConfig = readFileSync(viteConfigPath, 'utf8');
const doc = readFileSync(docPath, 'utf8');

describe('dev-only UI gallery entry', () => {
  it('exists and loads the real gallery entry, not the app', () => {
    expect(existsSync(mainPath)).toBe(true);
    expect(html).toContain('id="root"');
    expect(html).toContain('/src/gallery/main.tsx');
    expect(html).not.toContain('/src/main.tsx');
  });

  it('is not a production build entry and is excluded from coverage', () => {
    expect(viteConfig).not.toContain('gallery.html');
    expect(viteConfig).toMatch(/exclude:\s*\[[\s\S]*'src\/gallery\/\*\*'/);
  });

  it('imports real source components, never copies', () => {
    for (const sourceImport of [
      "'../components/ui/Button'",
      "'../components/cards/CardFrame'",
      "'../components/cards/CardActionGrid'",
      "'../components/cards/ReasonChips'",
      "'../components/cards/ActivityInProgressBanner'",
      "'../components/ChatInput'",
      "'../components/activity/EndedComposer'",
      "'../components/activity/ActivityExitButton'",
      "'../components/activity/ActivityExitDialog'",
      "'../components/panels/PanelLayoutProvider'",
      "'../components/panels/PanelSection'",
      "'../components/panels/PanelSubsection'",
      "'../components/panels/PanelStack'",
      "'../components/help/HelpPopover'",
      "'../components/PrivacyModal'",
      "'../components/TermsModal'",
      "'../components/AppLoadingOverlay'",
    ]) {
      expect(app).toContain(sourceImport);
    }
  });

  it('covers the four contract families named in the exit criteria', () => {
    for (const family of [
      'contract 1: card system',
      'contract 2: composer and activity',
      'contract 3: panel primitives',
      'contract 4: overlays',
    ]) {
      expect(app.toLowerCase()).toContain(family);
    }
  });

  it('offers theme, locale, direction, content length and state controls', () => {
    for (const control of ['theme', 'locale', 'direction', 'content-length', 'state']) {
      expect(app).toContain(`data-gallery-control="${control}"`);
    }
    for (const locale of ['en-US', 'ar-SA', 'es-ES', 'fr-FR']) {
      expect(app).toContain(locale);
    }
    for (const theme of ['light', 'dark']) {
      expect(app).toContain(theme);
    }
  });
});

describe('visual QA doc records the gallery', () => {
  it('marks the gallery as built with its route, coverage and remaining gaps', () => {
    expect(doc).toContain('/gallery.html');
    expect(doc).toContain('contract 1: card system');
    expect(doc).toContain('contract 2: composer and activity');
    expect(doc).toContain('contract 3: panel primitives');
    expect(doc).toContain('contract 4: overlays');
    expect(doc).not.toContain('It will cover contract components 1–4');
  });

  it('keeps the visual gate test focused on the gate', () => {
    expect(existsSync(visualGateTestPath)).toBe(true);
  });
});
