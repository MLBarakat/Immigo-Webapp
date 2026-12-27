import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * Phase 4 accessibility contract (plan §8.2, UI-A11Y-01).
 *
 * Locks the contract front matter, scenario links, required sections, WCAG 2.2
 * AA items, dialog taxonomy, keyboard coverage, reduced-motion policy and the
 * code evidence the contract describes. It does not approve any gated fix
 * listed as an open question.
 */

const root = resolve(__dirname, '../..');
const docPath = resolve(root, 'docs/ui-spec/05-accessibility-contract.md');
const acceptancePath = resolve(root, 'tests/ui-agent/ui-acceptance.json');
const a11ySpecPath = resolve(root, 'tests/ui-agent/specs/features/a11y/a11y.spec.ts');
const tokensPath = resolve(root, 'src/styles/tokens.json');
const cssPath = resolve(root, 'src/index.css');

const doc = readFileSync(docPath, 'utf8');
const readme = readFileSync(resolve(root, 'docs/ui-spec/README.md'), 'utf8');
const acceptance = JSON.parse(readFileSync(acceptancePath, 'utf8')) as {
  scenarios: Array<{
    id: string;
    category: string;
    status: string;
    spec?: string;
    uiSpec?: string;
  }>;
};

const frontMatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(doc)?.[1] ?? '';
const field = (key: string): string =>
  new RegExp(`^${key}:\\s*(.*)$`, 'm').exec(frontMatter)?.[1].trim() ?? '';
const inlineList = (key: string): string[] =>
  field(key)
    .replace(/^\[|\]$/g, '')
    .split(',')
    .map((item) => item.trim().replace(/^['"]|['"]$/g, ''))
    .filter(Boolean);

const scenarioById = new Map(acceptance.scenarios.map((scenario) => [scenario.id, scenario]));
const A11Y_SCENARIOS = ['A11Y-01', 'A11Y-02', 'A11Y-03', 'A11Y-04'] as const;

interface TableRow {
  cells: string[];
}

function tableRows(sectionHeading: string): TableRow[] {
  const escaped = sectionHeading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const section = new RegExp(`^${escaped}\\s*$([\\s\\S]*?)^## `, 'm').exec(doc)?.[1];
  expect(section, `doc must have section ${sectionHeading}`).toBeTruthy();
  const rows: TableRow[] = [];
  for (const line of (section ?? '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('|')) continue;
    const cells = trimmed.slice(1, -1).split('|').map((cell) => cell.trim());
    if (cells.every((cell) => /^:?-+:?$/.test(cell))) continue;
    rows.push({ cells });
  }
  return rows.slice(1);
}

describe('Phase 4 accessibility contract', () => {
  it('declares UI-A11Y-01 as an Approved spec linked to the existing accessibility scenarios', () => {
    expect(field('id')).toBe('UI-A11Y-01');
    expect(field('title')).toBe('Accessibility contract');
    expect(field('status')).toBe('Approved');
    expect(field('owner')).toBe('Product owner');
    expect(field('reviewed')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(field('commit')).toMatch(/^[0-9a-f]{7,40}$/);
    expect(inlineList('features')).toEqual(
      expect.arrayContaining(['F-01', 'F-06', 'F-08', 'F-10', 'F-11', 'F-12', 'F-17', 'F-19']),
    );
    expect(inlineList('adrs')).toEqual(expect.arrayContaining(['0007', '0009']));

    const listed = inlineList('scenarios');
    expect(listed).toEqual(expect.arrayContaining([...A11Y_SCENARIOS]));
    for (const id of listed) {
      expect(scenarioById.has(id), `front matter scenario ${id} is in ui-acceptance.json`).toBe(
        true,
      );
    }

    expect(existsSync(a11ySpecPath), 'a11y.spec.ts must exist').toBe(true);
    const specSource = readFileSync(a11ySpecPath, 'utf8');
    for (const id of A11Y_SCENARIOS) {
      const scenario = scenarioById.get(id);
      expect(scenario, `${id} must be registered`).toBeTruthy();
      expect(scenario?.category).toBe('Accessibility');
      expect(scenario?.status).toBe('passing');
      expect(scenario?.spec).toBe('specs/features/a11y/a11y.spec.ts');
      expect(scenario?.uiSpec, `${id} links to UI-A11Y-01`).toBe('UI-A11Y-01');
      expect(specSource, `a11y.spec.ts mentions ${id}`).toContain(id);
    }

    expect(readme, 'README file map lists the accessibility contract').toContain(
      '05-accessibility-contract.md',
    );
  });

  it('locks the conformance target, WCAG 2.2 items and code evidence', () => {
    for (const heading of [
      '## Conformance target',
      '## WCAG 2.2 AA items',
      '## Focus model',
      '## Per-component keyboard tables',
      '## Dialog and overlay taxonomy',
      '## Reduced motion policy',
      '## Manual accessibility checklist',
      '## Test map',
      '## Open questions and gated work',
      '## Prohibited patterns',
    ]) {
      expect(doc, `doc has heading ${heading}`).toContain(heading);
    }

    for (const phrase of [
      'WCAG 2.2 AA',
      '44 px preferred',
      '24 px floor',
      'Focus Not Obscured',
      'Dragging Movements',
      'Consistent Help',
      'Accessible Authentication',
      'Target Size',
      'Web Content Accessibility Guidelines',
      'zero serious or critical',
      'docs/CONSTITUTION.md',
      'overlays.md',
      'radioGroupKeys.ts',
      'useFocusTrap',
      'HelpPopover',
      'useDraggableOverlay',
      'autoComplete="username"',
      'autoComplete="current-password"',
      'autoComplete="new-password"',
      'prefers-reduced-motion: reduce',
      '--motion-duration-fast',
      '--motion-duration-base',
      '--motion-duration-slow',
      'NVDA',
      'VoiceOver',
      'forced-colors',
      '200%',
      'gated',
    ]) {
      expect(doc, `doc states "${phrase}"`).toContain(phrase);
    }

    const tokens = JSON.parse(readFileSync(tokensPath, 'utf8')) as {
      motion?: { duration?: Record<string, string>; reducedMotion?: string };
    };
    expect(tokens.motion?.duration).toMatchObject({
      instant: '0ms',
      fast: '150ms',
      base: '200ms',
      slow: '300ms',
    });
    expect(tokens.motion?.reducedMotion).toContain('Decoration stops');

    const cssSource = readFileSync(cssPath, 'utf8');
    expect(cssSource).toContain('@media (prefers-reduced-motion: reduce)');
    const reducedMotionBlock =
      /@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*)\}\s*$/.exec(cssSource)?.[1] ?? '';
    for (const phrase of [
      'animation: none !important',
      'transition-duration: var(--motion-duration-instant',
      '.animate-pulse',
      '.animate-spin',
      '.animate-scale-in',
      '.liquid-wave',
      '.waveform-bar',
      '.gravity-particle',
      '.intro-error',
      '.status-enter-active',
      'opacity: 1',
      'transform: none',
    ]) {
      expect(reducedMotionBlock, `reduced motion block contains ${phrase}`).toContain(phrase);
    }
    const footerSource = readFileSync(resolve(root, 'src/components/Footer.tsx'), 'utf8');
    expect(footerSource, 'Footer reads the reduced-motion preference').toContain(
      'prefers-reduced-motion: reduce',
    );
    expect(footerSource, 'Footer disables the marquee transition under reduce').toContain(
      'transition: prefersReducedMotion',
    );
    const loadingOverlayPath = resolve(root, 'src/components/AppLoadingOverlay.tsx');
    expect(existsSync(loadingOverlayPath), 'AppLoadingOverlay.tsx must exist').toBe(true);
    const loadingOverlaySource = readFileSync(loadingOverlayPath, 'utf8');
    expect(loadingOverlaySource, 'AppLoadingOverlay exposes status').toContain('role="status"');
    expect(loadingOverlaySource, 'AppLoadingOverlay exposes aria-busy').toContain(
      'aria-busy="true"',
    );

    const focusTrapSource = readFileSync(resolve(root, 'src/hooks/useFocusTrap.ts'), 'utf8');
    expect(focusTrapSource).toContain('openTraps');
    expect(focusTrapSource).toContain('lastPressedControl');
    expect(focusTrapSource).toContain('previousFocusRef');

    const authPageSource = readFileSync(resolve(root, 'src/components/AuthPage.tsx'), 'utf8');
    expect(authPageSource, 'AuthPage sign-up full name has autoComplete="name"').toContain(
      'autoComplete="name"',
    );
    expect(authPageSource, 'AuthPage email autocomplete switches by mode').toContain(
      "autoComplete={isLogin ? 'username' : 'email'}",
    );

    const radioKeysSource = readFileSync(
      resolve(root, 'src/components/onboarding/radioGroupKeys.ts'),
      'utf8',
    );
    expect(radioKeysSource).toContain("event.key === 'ArrowRight' && !isRtl");
    expect(radioKeysSource).toContain("event.key === 'Home'");
    expect(radioKeysSource).toContain("event.key === 'End'");

    // Every modal named in the overlays.md Escape table really does
    // register an Escape handler today.
    for (const modal of [
      'HelpSupportModal',
      'PrivacyModal',
      'TermsModal',
      'SubscriptionModal',
      'InviteFriendsModal',
      'NotificationsPanel',
      'MicConsentModal',
    ]) {
      const source = readFileSync(resolve(root, `src/components/${modal}.tsx`), 'utf8');
      expect(source, `${modal} has an Escape handler`).toContain("event.key === 'Escape'");
    }
  });

  it('defines the dialog taxonomy and covers every component area in keyboard tables', () => {
    const taxonomy = tableRows('## Dialog and overlay taxonomy');
    const types = taxonomy.map((row) => row.cells[0]?.replace(/\*\*/g, '').trim());
    for (const required of [
      'Modal dialog',
      'Non-modal popover',
      'Bottom sheet',
      'Disclosure',
      'Toast',
      'Live region',
    ]) {
      expect(types, `taxonomy has ${required}`).toContain(required);
    }
    for (const row of taxonomy) {
      expect(row.cells.length, `taxonomy row ${row.cells[0]} has 5 columns`).toBe(5);
      for (const cell of row.cells) {
        expect(cell.length, `taxonomy row ${row.cells[0]} has no empty cell`).toBeGreaterThan(0);
      }
    }

    const keyboard = tableRows('## Per-component keyboard tables');
    expect(keyboard.length, 'keyboard table has a row per component area').toBeGreaterThanOrEqual(18);
    for (const row of keyboard) {
      expect(row.cells.length, `keyboard row ${row.cells[0]} has 6 columns`).toBe(6);
      for (const cell of row.cells) {
        expect(cell.length, `keyboard row ${row.cells[0]} has no empty cell`).toBeGreaterThan(0);
      }
    }
    const keyboardText = keyboard.map((row) => row.cells[0]).join('\n');
    for (const component of [
      'Header',
      'LanguageSelector',
      'Footer',
      'PanelDisclosure',
      'HelpPopover',
      'FocusAreaCombobox',
      'SegmentBar',
      'CardStage',
      'CardFrame',
      'CardActionGrid',
      'CenterPanel',
      'ActivityExitDialog',
      'WelcomeModal',
      'ApplicationSettingsModal',
      'AccountSettingsPage',
      'AuthPage',
      'PasswordStrengthChecker',
      'NotificationsPanel',
      'MobileMenuOverlay',
      'ProgressReportViewer',
    ]) {
      expect(keyboardText, `keyboard table covers ${component}`).toContain(component);
    }
    const languageSelectorRow = keyboard.find((row) =>
      row.cells[0]?.includes('LanguageSelector'),
    );
    expect(languageSelectorRow, 'keyboard table has a LanguageSelector row').toBeTruthy();
    const languageSelectorRowText = languageSelectorRow?.cells.join(' | ') ?? '';
    for (const key of ['ArrowUp', 'ArrowDown', 'Home', 'End', 'Escape', 'roving']) {
      expect(
        languageSelectorRowText,
        `LanguageSelector row records implemented ${key} behavior`,
      ).toContain(key);
    }
    const languageSelectorSource = readFileSync(
      resolve(root, 'src/components/LanguageSelector.tsx'),
      'utf8',
    );
    for (const key of ["'ArrowDown'", "'ArrowUp'", "'Home'", "'End'", "'Escape'", 'tabIndex']) {
      expect(languageSelectorSource, `LanguageSelector handles ${key}`).toContain(key);
    }
    const comboboxSource = readFileSync(
      resolve(root, 'src/components/FocusAreaCombobox.tsx'),
      'utf8',
    );
    expect(comboboxSource, 'FocusAreaCombobox handles Backspace chip removal').toContain(
      "event.key === 'Backspace'",
    );
    const settingsSource = readFileSync(
      resolve(root, 'src/components/ApplicationSettingsModal.tsx'),
      'utf8',
    );
    expect(settingsSource, 'ApplicationSettingsModal reuses radioGroupKeys').toContain(
      'handleRadioGroupKeys(event, isArabic)',
    );
    expect(settingsSource, 'ApplicationSettingsModal uses roving tabindex').toContain(
      'tabIndex=',
    );
    const settingsRow = keyboard.find((row) =>
      row.cells[0]?.includes('ApplicationSettingsModal'),
    );
    expect(settingsRow, 'keyboard table has an ApplicationSettingsModal row').toBeTruthy();
    const settingsRowText = settingsRow?.cells.join(' | ') ?? '';
    for (const phrase of ['radioGroupKeys', 'ArrowLeft', 'Home', 'roving']) {
      expect(settingsRowText, `ApplicationSettingsModal row records ${phrase}`).toContain(
        phrase,
      );
    }
    expect(doc, 'records the FocusAreaCombobox Backspace behavior').toMatch(
      /FocusAreaCombobox[\s\S]{0,700}Backspace/i,
    );
  });

  it('classifies reduced motion state cues versus decoration and lists the manual checklist', () => {
    const motion = tableRows('## Reduced motion policy');
    expect(motion.length, 'motion table has rows').toBeGreaterThanOrEqual(6);
    for (const row of motion) {
      expect(row.cells.length, `motion row ${row.cells[0]} has 5 columns`).toBe(5);
    }
    const motionText = motion.map((row) => row.cells.join(' | ')).join('\n');
    for (const animation of [
      'animate-pulse',
      'animate-spin',
      'animate-exit-ring',
      '.liquid-wave',
      'animate-scale-in',
      'Footer',
    ]) {
      expect(motionText, `motion table covers ${animation}`).toContain(animation);
    }
    expect(motionText, 'classifies state cues').toContain('State cue');
    expect(motionText, 'classifies decoration').toContain('Decoration');

    const checklistSection =
      /^## Manual accessibility checklist\s*$([\s\S]*?)^## /m.exec(doc)?.[1] ?? '';
    for (const item of [
      'Keyboard-only',
      'NVDA',
      'VoiceOver',
      '200%',
      'forced-colors',
      'recorded in a receipt',
      'not run',
    ]) {
      expect(checklistSection, `checklist mentions ${item}`).toContain(item);
    }
  });

  it('gives header icon buttons, the account avatar, modal close controls and combobox chips 44 px targets', () => {
    const headerSource = readFileSync(resolve(root, 'src/components/Header.tsx'), 'utf8');
    const headerButtons = headerSource.match(/<button\b[^>]*>/g) ?? [];
    expect(headerButtons.length, 'Header renders all icon buttons').toBe(8);
    for (const tag of headerButtons) {
      const classes = /className="([^"]*)"/.exec(tag)?.[1] ?? '';
      const has44Target =
        (classes.includes('min-h-11') && classes.includes('min-w-11')) ||
        (classes.includes('h-11') && classes.includes('w-11'));
      expect(
        has44Target,
        `Header button has a 44 px class: ${tag.replace(/\s+/g, ' ')}`,
      ).toBe(true);
    }

    const closeTargets: Array<{ file: string; label: RegExp }> = [
      { file: 'ApplicationSettingsModal.tsx', label: /aria-label=\{t\('close'\)\}/ },
      { file: 'HelpSupportModal.tsx', label: /aria-label=\{t\('help\.close'\)\}/ },
      { file: 'InviteFriendsModal.tsx', label: /aria-label=\{t\('invite\.close'\)\}/ },
      { file: 'NotificationsPanel.tsx', label: /aria-label=\{t\('notifications\.close'\)\}/ },
      { file: 'MicConsentModal.tsx', label: /aria-label=\{t\('workspace\.voice\.cancel'\)\}/ },
      { file: 'PrivacyModal.tsx', label: /aria-label=\{`/ },
      { file: 'TermsModal.tsx', label: /aria-label=\{`/ },
      { file: 'SubscriptionModal.tsx', label: /aria-label=\{t\('subscription\.close'\)\}/ },
      { file: 'MobileMenuOverlay.tsx', label: /aria-label=\{t\('menu\.close'\)\}/ },
      { file: 'AccountSettingsPage.tsx', label: /aria-label=\{t\('account\.close'\)\}/ },
    ];
    for (const { file, label } of closeTargets) {
      const source = readFileSync(resolve(root, `src/components/${file}`), 'utf8');
      const matches = (source.match(/<button\b[^>]*>/g) ?? []).filter((tag) => label.test(tag));
      expect(matches.length, `${file} has a close button`).toBeGreaterThan(0);
      for (const tag of matches) {
        const classes = /className="([^"]*)"/.exec(tag)?.[1] ?? '';
        expect(classes, `${file} close button has min-h-11`).toContain('min-h-11');
        expect(classes, `${file} close button has min-w-11`).toContain('min-w-11');
      }
    }

    const comboboxSource = readFileSync(
      resolve(root, 'src/components/FocusAreaCombobox.tsx'),
      'utf8',
    );
    const chipClasses =
      /aria-label=\{t\('focusAreas\.remove'[\s\S]*?className="([^"]+)"/.exec(comboboxSource)?.[1] ??
      '';
    expect(chipClasses, 'FocusAreaCombobox chip has min-h-11').toContain('min-h-11');
    expect(chipClasses, 'FocusAreaCombobox chip no longer uses min-h-8').not.toContain('min-h-8');
  });

  it('prevents sticky headers and the status island from obscuring focused controls', () => {
    const leftPanelSource = readFileSync(resolve(root, 'src/components/LeftPanel.tsx'), 'utf8');
    const rightPanelSource = readFileSync(resolve(root, 'src/components/RightPanel.tsx'), 'utf8');
    const historySource = readFileSync(
      resolve(root, 'src/components/ConversationHistory.tsx'),
      'utf8',
    );
    expect(leftPanelSource, 'LeftPanel scroller reserves space below sticky sections').toContain(
      'scroll-pt-12',
    );
    expect(rightPanelSource, 'RightPanel scroller reserves space below sticky sections').toContain(
      'scroll-pt-12',
    );
    expect(historySource, 'ConversationHistory reserves space below the status island').toContain(
      'scroll-pt-20',
    );
    expect(doc, 'contract records panel scroll padding').toContain('scroll-pt-12');
    expect(doc, 'contract records status-island scroll padding').toContain('scroll-pt-20');
  });

  it('syncs the overlay inventory and desktop HelpPopover reading-order evidence', () => {
    const overlays = readFileSync(resolve(root, 'docs/ui-spec/specs/overlays.md'), 'utf8');
    const panelDocs = readFileSync(
      resolve(root, 'docs/ui-spec/specs/panel-primitives.md'),
      'utf8',
    );
    for (const overlay of [
      'ProgressReportViewer',
      'mode dialog',
      'session-replaced',
    ]) {
      expect(overlays, `overlays.md inventory includes ${overlay}`).toContain(overlay);
    }
    expect(overlays, 'overlays.md records MicConsentModal Escape').toMatch(
      /MicConsentModal[^\n]*Escape/,
    );
    expect(overlays, 'overlays.md documents z-critical alertdialog').toContain('z-critical');
    expect(overlays, 'overlays.md drops the false no-modal-lacks-Escape claim').not.toContain(
      'No overlay in this inventory lacks an Escape handler',
    );
    const viewerSource = readFileSync(
      resolve(root, 'src/components/reports/ProgressReportViewer.tsx'),
      'utf8',
    );
    expect(viewerSource, 'ProgressReportViewer registers Escape').toContain(
      "event.key === 'Escape'",
    );
    const rightPanelSource = readFileSync(resolve(root, 'src/components/RightPanel.tsx'), 'utf8');
    expect(rightPanelSource, 'RightPanel registers Escape for its dialogs').toContain(
      "event.key === 'Escape'",
    );

    const helpDesktopPath = resolve(root, 'src/components/help/__tests__/HelpPopoverDesktop.test.tsx');
    expect(existsSync(helpDesktopPath), 'HelpPopoverDesktop.test.tsx must exist').toBe(true);
    const helpDesktopSource = readFileSync(helpDesktopPath, 'utf8');
    expect(helpDesktopSource, 'desktop HelpPopover test forces the desktop branch').toContain(
      "vi.mock('../../../hooks/useMediaQuery', () => ({ default: () => true }))",
    );
    expect(helpDesktopSource, 'desktop HelpPopover test checks aria-controls').toContain(
      'aria-controls',
    );
    expect(helpDesktopSource, 'desktop HelpPopover test checks content reading order').toContain(
      'readingOrder',
    );
    expect(doc, 'contract links the desktop HelpPopover test').toContain(
      'HelpPopoverDesktop.test.tsx',
    );
    expect(doc, 'contract drops the open desktop HelpPopover reading-order question').not.toContain(
      'keyboard reading order/announcement of the popover content has no dedicated test',
    );
    expect(doc, 'contract drops the ProgressReportViewer inventory open question').not.toContain(
      'not listed in `overlays.md`',
    );
    expect(panelDocs, 'panel primitives records desktop HelpPopover reading order').toContain(
      'reading order',
    );
  });
});
