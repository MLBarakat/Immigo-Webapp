import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const LOCALES = ['en-US', 'es-ES', 'fr-FR', 'ar-SA'] as const;
const NAMESPACES = ['conversation', 'common', 'account', 'settings'] as const;

/** Retired terms from the copy table (§3). Case-insensitive; values only. */
const RETIRED_TERMS = [
  'graded-answer',
  'mastered',
  'standard interview',
  'performance & exports',
  'session analytics',
  'question bank mastery',
  'uscis study bank',
  'saved automatically',
  'suggested weekly target',
  'configuration & control',
  'learning & resources',
];

function readLocale(lng: string, ns: string): unknown {
  const file = path.join(process.cwd(), 'src', 'i18n', 'locales', lng, `${ns}.json`);
  return JSON.parse(readFileSync(file, 'utf8'));
}

function stringValues(value: unknown, trail: string[] = []): { path: string; value: string }[] {
  if (typeof value === 'string') return [{ path: trail.join('.'), value }];
  if (Array.isArray(value)) return value.flatMap((item, index) => stringValues(item, [...trail, String(index)]));
  if (value && typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .flatMap(([key, child]) => stringValues(child, [...trail, key]));
  }
  return [];
}

function keyPaths(value: unknown, trail: string[] = []): string[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return [trail.join('.')];
  return Object.entries(value as Record<string, unknown>)
    .flatMap(([key, child]) => keyPaths(child, [...trail, key]));
}

describe('retired terms (T1.4)', () => {
  it.each(LOCALES)('%s contains no retired term in any locale value', (lng) => {
    for (const ns of NAMESPACES) {
      const values = stringValues(readLocale(lng, ns));
      for (const { path: keyPath, value } of values) {
        // Interpolation placeholders (`{mastered}`) are variables, not learner copy.
        const prose = value.replace(/\{[^}]*\}/g, '').toLowerCase();
        for (const term of RETIRED_TERMS) {
          expect(
            prose.includes(term),
            `${lng}/${ns}:${keyPath} still contains "${term}"`,
          ).toBe(false);
        }
      }
    }
  });
});

describe('PR-D retired workspace copy (§8, §9)', () => {
  /**
   * Exact key paths deleted in PR-D. They must not come back in any locale,
   * even as dead copy, because the UI that read them is gone.
   */
  const REMOVED_KEYS = [
    'workspace.left.savedFocus',
    'workspace.left.applySavedFocus',
    'workspace.left.weeklyProgress.title',
    'workspace.left.weeklyProgress.settings',
    'workspace.left.weeklyProgress.loading',
    'workspace.left.weeklyProgress.error',
    'workspace.left.weeklyProgress.countWithTarget',
    'workspace.left.weeklyProgress.countWithoutTarget',
    'workspace.left.weeklyProgress.savedFocus',
    'workspace.left.weeklyProgress.applyFocus',
    'workspace.left.weeklyProgress.confirmTitle',
    'workspace.left.weeklyProgress.confirmDescription',
    'workspace.left.weeklyProgress.applyFailed',
    'workspace.left.weeklyProgress.cancel',
    'workspace.left.weeklyProgress.applying',
    'workspace.left.weeklyProgress.confirmApply',
    'workspace.left.weeklyProgress.modes.practice',
    'workspace.left.weeklyProgress.modes.study',
    'workspace.left.weeklyProgress.modes.standard',
    'workspace.progress.simulations.startLink',
    'workspace.progress.simulations.startButton',
    'workspace.progress.journey.byArea',
    'workspace.progress.footer.openReport',
    'workspace.progress.footer.noReport',
    'workspace.progress.activity.headlineStarting',
    'workspace.progress.activity.headlineMultiple',
    'workspace.progress.activity.dayTooltip',
    'workspace.progress.activity.summary',
    'workspace.progress.activity.footnote',
  ] as const;

  /** Removed English values; none may survive under another key. */
  const REMOVED_VALUES = [
    'Start Interview Simulation',
    'Active on {{n}} of the last 14 days',
    'Apply saved focus',
    'Saved focus',
    'Open today\'s full report',
    'Your first report appears after your first session',
  ] as const;

  function hasKeyPath(value: unknown, keyPath: string): boolean {
    let current: unknown = value;
    for (const segment of keyPath.split('.')) {
      if (!current || typeof current !== 'object' || Array.isArray(current)) return false;
      if (!Object.prototype.hasOwnProperty.call(current, segment)) return false;
      current = (current as Record<string, unknown>)[segment];
    }
    return true;
  }

  it.each(LOCALES)('%s no longer carries the removed PR-D keys', (lng) => {
    const conversation = readLocale(lng, 'conversation');
    for (const key of REMOVED_KEYS) {
      expect(hasKeyPath(conversation, key), `${lng}:${key} should be deleted`).toBe(false);
    }
  });

  it('en-US no longer contains the removed copy under any key', () => {
    const values = stringValues(readLocale('en-US', 'conversation'));
    for (const { path: keyPath, value } of values) {
      for (const retired of REMOVED_VALUES) {
        expect(value.includes(retired), `en-US:${keyPath} still contains "${retired}"`).toBe(false);
      }
    }
  });

  it('the new PR-D copy contains no readiness, projection, urgency or days-to-ready wording (R-5)', () => {
    const prefixes = [
      'workspace.right.nextStep.',
      'workspace.right.weeklyExplain.',
      'workspace.progress.activity.',
    ];
    const forbidden: Record<(typeof LOCALES)[number], RegExp> = {
      'en-US': /readiness|probability|projection|projected|days? to ready|ready in|urgency|urgent/i,
      'es-ES': /preparaci[oó]n|probabilidad|proyecci[oó]n|listo en|d[ií]as para|urgencia/i,
      'fr-FR': /pr[ée]paration|probabilit[ée]|projection|pr[êe]t dans|jours avant|urgence/i,
      'ar-SA': /الاستعداد|احتمال|جاهز خلال|أيام حتى|عاجل/,
    };

    for (const lng of LOCALES) {
      const values = stringValues(readLocale(lng, 'conversation')).filter((entry) =>
        prefixes.some((prefix) => entry.path.startsWith(prefix)),
      );
      expect(values.length).toBeGreaterThan(0);
      for (const { path: keyPath, value } of values) {
        expect(forbidden[lng].test(value), `${lng}:${keyPath} uses forbidden R-5 wording`).toBe(false);
      }
    }
  });
});

describe('locale parity (T1.5)', () => {
  // Conversation holds every workspace string this plan adds; the older account
  // namespace has pre-existing gaps that are out of scope here.
  it.each(['conversation'] as const)('%s has the same keys in all four locales', (ns) => {
    const reference = new Set(keyPaths(readLocale('en-US', ns)).sort());
    for (const lng of LOCALES.slice(1)) {
      const keys = new Set(keyPaths(readLocale(lng, ns)).sort());
      const missing = [...reference].filter((key) => !keys.has(key));
      const extra = [...keys].filter((key) => !reference.has(key));
      expect(missing, `${lng} missing keys`).toEqual([]);
      expect(extra, `${lng} extra keys`).toEqual([]);
    }
  });

  it('ar-SA workspace copy contains Arabic script', () => {
    const values = stringValues(readLocale('ar-SA', 'conversation'))
      .filter((entry) => entry.path.startsWith('workspace.'));
    const withArabic = values.filter((entry) => /[\u0600-\u06FF]/.test(entry.value));
    expect(withArabic.length).toBeGreaterThan(50);
  });
});
