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
