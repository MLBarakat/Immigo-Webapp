import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { FSI, PDI, firstStrongDirection, isolateBidi } from '../../src/utils/bidi';

/**
 * Phase 4 direction contract (plan §8.3, UI-DIR-01).
 *
 * Locks the contract front matter, scenario links, the per-surface table, the
 * global-LTR strategy and the helper extension points. It does not prescribe
 * any gated visible change listed in the contract open questions.
 */

const root = resolve(__dirname, '../..');
const docPath = resolve(root, 'docs/ui-spec/02-direction-contract.md');
const acceptancePath = resolve(root, 'tests/ui-agent/ui-acceptance.json');
const directionSpecPath = resolve(
  root,
  'tests/ui-agent/specs/features/locale/direction.spec.ts',
);
const bidiTestPath = resolve(root, 'src/utils/__tests__/bidi.test.ts');

const doc = readFileSync(docPath, 'utf8');
const readme = readFileSync(resolve(root, 'docs/ui-spec/README.md'), 'utf8');
const acceptance = JSON.parse(readFileSync(acceptancePath, 'utf8')) as {
  scenarios: Array<{
    id: string;
    category: string;
    persona?: string;
    status: string;
    spec?: string;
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

const NEW_SCENARIOS = ['I18N-04', 'I18N-05', 'I18N-06', 'I18N-07'] as const;

const REQUIRED_SURFACES = [
  'Document root and shell',
  'Header and footer',
  'Left and right panels',
  'Center panel and composer',
  'Conversation history and messages',
  'Cards and card actions',
  'Analytics and charts',
  'Reports, facts and print',
  'Onboarding',
  'Auth page',
  'Mobile navigation and menu',
  'Overlays and dialogs',
  'Account settings and account deleted',
  'Activity exit and paused notices',
  'Mixed content and bidi isolation',
] as const;

interface SurfaceRow {
  surface: string;
  cells: string[];
}

function surfaceRows(): SurfaceRow[] {
  const section = /^## Per-surface contract\s*$([\s\S]*?)^## /m.exec(doc)?.[1];
  expect(section, 'doc must have a Per-surface contract section').toBeTruthy();
  const lines = (section ?? '').split(/\r?\n/);
  const rows: SurfaceRow[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('|')) continue;
    const cells = trimmed.slice(1, -1).split('|').map((cell) => cell.trim());
    if (cells.length < 2) continue;
    if (/^-+$/.test(cells[0].replace(/:/g, '').trim())) continue;
    if (cells[0] === 'Surface') continue;
    const surface = cells[0].replace(/\*\*/g, '').trim();
    rows.push({ surface, cells });
  }
  return rows;
}

describe('Phase 4 direction contract', () => {
  it('declares UI-DIR-01 as an Approved spec with registered scenarios and a direction spec', () => {
    expect(field('id')).toBe('UI-DIR-01');
    expect(field('title')).toBe('Direction contract');
    expect(field('status')).toBe('Approved');
    expect(field('owner')).toBe('Product owner');
    expect(field('reviewed')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(field('commit')).toMatch(/^[0-9a-f]{7,40}$/);
    expect(inlineList('features')).toEqual(
      expect.arrayContaining(['F-01', 'F-08', 'F-09', 'F-10', 'F-11']),
    );
    expect(inlineList('adrs')).toEqual(expect.arrayContaining(['0007', '0009']));

    const listed = inlineList('scenarios');
    expect(listed).toEqual(
      expect.arrayContaining(['I18N-01', 'I18N-02', 'I18N-03', ...NEW_SCENARIOS]),
    );
    for (const id of listed) {
      expect(scenarioById.has(id), `front matter scenario ${id} is in ui-acceptance.json`).toBe(
        true,
      );
    }

    expect(existsSync(directionSpecPath), 'direction.spec.ts must exist').toBe(true);
    const specSource = readFileSync(directionSpecPath, 'utf8');
    for (const id of NEW_SCENARIOS) {
      const scenario = scenarioById.get(id);
      expect(scenario, `${id} must be registered`).toBeTruthy();
      expect(scenario?.category).toBe('Locale');
      expect(scenario?.status).toBe('passing');
      expect(scenario?.spec).toBe('specs/features/locale/direction.spec.ts');
      expect(specSource, `direction.spec.ts mentions ${id}`).toContain(id);
    }
    expect(scenarioById.get('I18N-04')?.persona).toBe('P11-arabic');
    expect(scenarioById.get('I18N-05')?.persona).toBe('P11-arabic');
    expect(scenarioById.get('I18N-06')?.persona).toBe('P11-arabic');
    expect(scenarioById.get('I18N-07')?.persona).toBe('P00-anon');

    expect(readme, 'README file map lists the direction contract').toContain(
      '02-direction-contract.md',
    );
  });

  it('locks every per-surface row and only references registered scenario ids', () => {
    const rows = surfaceRows();
    const surfaces = rows.map((row) => row.surface);
    expect(surfaces).toEqual(expect.arrayContaining([...REQUIRED_SURFACES]));

    let rowsWithScenario = 0;
    const referenced = new Set<string>();
    for (const row of rows) {
      expect(row.cells, `${row.surface} has all 7 columns`).toHaveLength(7);
      for (const [index, cell] of row.cells.entries()) {
        expect(cell.length, `${row.surface} column ${index + 1} is not empty`).toBeGreaterThan(0);
      }
      const ids = row.cells[6].match(/\b[A-Z0-9]{3,5}-\d{2}\b/g) ?? [];
      if (ids.length > 0) rowsWithScenario += 1;
      for (const id of ids) {
        expect(scenarioById.has(id), `${row.surface} scenario ${id} is registered`).toBe(true);
        referenced.add(id);
      }
    }
    expect(rowsWithScenario, 'most surfaces map to at least one registered scenario').toBeGreaterThanOrEqual(12);
    for (const id of NEW_SCENARIOS) {
      expect(referenced.has(id), `surface table references ${id}`).toBe(true);
    }
  });

  it('keeps the global LTR strategy, helper target and bidi rules explicit', () => {
    for (const heading of [
      '## Global direction strategy',
      '## Per-surface contract',
      '## Bidi isolation rules',
      '## Target helper shape (gated migration)',
      '## Open questions and gated work',
      '## Prohibited patterns',
      '## Test map',
    ]) {
      expect(doc, `doc has heading ${heading}`).toContain(heading);
    }

    for (const phrase of [
      'root stays LTR',
      'requires a C3 decision',
      'getLanguageDirection()',
      'applyLanguageDirection()',
      'useDirection()',
      '{ dir, isRtl }',
      'per-surface migration',
      '<bdi>',
      'dir="auto"',
      'dir="ltr"',
      'isolateBidi',
      'firstStrongDirection',
      "numberingSystem: 'latn'",
      'identity icon',
      'gated',
    ]) {
      expect(doc, `doc states "${phrase}"`).toContain(phrase);
    }

    const i18nSource = readFileSync(resolve(root, 'src/i18n/index.ts'), 'utf8').replace(/\r\n/g, '\n');
    expect(i18nSource).toMatch(
      /export function getLanguageDirection\([^)]*\): 'ltr' \| 'rtl' \{[\s\S]*?return 'ltr';/,
    );
    expect(i18nSource).toMatch(
      /export function applyLanguageDirection\([^)]*\): 'ltr' \| 'rtl' \{[\s\S]*?document\.documentElement\.dir = 'ltr';/,
    );

    const hookSource = readFileSync(
      resolve(root, 'src/hooks/useDirection.ts'),
      'utf8',
    );
    expect(hookSource).toContain("return i18n.language === 'ar-SA' ? 'rtl' : 'ltr';");

    expect(existsSync(bidiTestPath), 'bidi unit test must exist').toBe(true);
    expect(firstStrongDirection('USCIS Form N-400')).toBe('ltr');
    expect(firstStrongDirection('هل تعرف USCIS؟')).toBe('rtl');
    expect(firstStrongDirection('2026 — 12:30')).toBeNull();
    expect(isolateBidi('N-400')).toBe(`${FSI}N-400${PDI}`);
  });
});
