import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * Phase 4 §8.1 responsive viewport matrix.
 *
 * Locks the owner-approved Q11 viewport registry, the per-category assignment
 * (the four surfaces rather than every registered scenario), the schema field, and the
 * responsive rules documented in the geometry contract.
 */

const root = resolve(__dirname, '../..');

interface Acceptance {
  viewports: Record<string, number[][]>;
  viewportCategories?: Record<
    string,
    { categories: string[]; viewports: string[] }
  >;
  scenarios: Array<{ id: string; category: string }>;
}

interface Schema {
  properties: Record<string, unknown>;
}

const acceptance = JSON.parse(
  readFileSync(resolve(root, 'tests/ui-agent/ui-acceptance.json'), 'utf8'),
) as Acceptance;
const schema = JSON.parse(
  readFileSync(resolve(root, 'tests/ui-agent/schemas/ui-acceptance.schema.json'), 'utf8'),
) as Schema;
const doc = readFileSync(resolve(root, 'docs/ui-spec/03-layout-and-responsive.md'), 'utf8');

const EXISTING: Record<string, number[][]> = {
  desktop: [
    [1280, 720],
    [1280, 800],
    [1024, 600],
  ],
  mobile: [
    [390, 844],
    [360, 640],
  ],
};

const EXTENDED: Record<string, number[][]> = {
  tabletPortrait: [[768, 1024]],
  tabletLandscape: [[1024, 768]],
  shortLandscape: [[844, 390]],
  largeDesktop: [[1920, 1080]],
  reflow320: [[320, 568]],
};

const SURFACES = ['Shell and panels', 'Cards', 'Composer', 'Overlays'] as const;

describe('Phase 4 responsive viewport matrix', () => {
  it('keeps the five existing viewports and adds the five Q11 named viewports', () => {
    for (const [name, sizes] of Object.entries(EXISTING)) {
      expect(acceptance.viewports[name], `${name} must be kept`).toEqual(sizes);
    }
    for (const [name, sizes] of Object.entries(EXTENDED)) {
      expect(acceptance.viewports[name], `${name} must be added`).toEqual(sizes);
    }
    expect(Object.keys(acceptance.viewports).sort()).toEqual(
      [...Object.keys(EXISTING), ...Object.keys(EXTENDED)].sort(),
    );
    for (const [name, sizes] of Object.entries(acceptance.viewports)) {
      for (const size of sizes) {
        expect(size, `${name} entries are [width, height]`).toHaveLength(2);
        expect(size.every((value) => Number.isInteger(value) && value > 0), name).toBe(true);
      }
    }
  });

  it('assigns the named viewports to the four scenario categories, not every scenario', () => {
    const categories = new Set(acceptance.scenarios.map((scenario) => scenario.category));
    const viewports = new Set(Object.keys(acceptance.viewports));
    const assignment = acceptance.viewportCategories;
    expect(assignment, 'viewportCategories must exist').toBeTruthy();
    expect(Object.keys(assignment ?? {}).sort()).toEqual([...SURFACES].sort());

    for (const surface of SURFACES) {
      const entry = assignment?.[surface];
      expect(entry, `${surface} assignment`).toBeTruthy();
      expect(entry?.categories.length, `${surface} categories`).toBeGreaterThan(0);
      for (const category of entry?.categories ?? []) {
        expect(categories.has(category), `${surface} category "${category}" exists`).toBe(true);
      }
      expect(new Set(entry?.viewports), `${surface} covers every named viewport`).toEqual(viewports);
    }

    for (const surface of SURFACES) {
      expect(doc, `doc names the ${surface} surface`).toContain(surface);
    }
  });

  it('documents the optional viewportCategories field in the registry schema', () => {
    const field = schema.properties.viewportCategories as
      | {
          type?: string;
          additionalProperties?: {
            required?: string[];
            properties?: Record<string, unknown>;
          };
        }
      | undefined;
    expect(field, 'schema must define viewportCategories').toBeTruthy();
    expect(field?.type).toBe('object');
    expect(field?.additionalProperties?.required).toEqual(['categories', 'viewports']);
    expect(field?.additionalProperties?.properties?.categories).toBeTruthy();
    expect(field?.additionalProperties?.properties?.viewports).toBeTruthy();
  });

  it('documents the named viewports and responsive rules in the geometry contract', () => {
    for (const [name, sizes] of Object.entries({ ...EXISTING, ...EXTENDED })) {
      expect(doc, `doc mentions ${name}`).toContain(name);
      for (const [width, height] of sizes) {
        expect(doc, `doc mentions ${width} x ${height}`).toMatch(
          new RegExp(`${width}\\D{0,12}${height}`),
        );
      }
    }
    for (const heading of [
      'Named viewports',
      'On-screen keyboard and visual viewport',
      'Long-string expansion',
      '200% zoom and reflow',
      'One-handed reach',
      'Inputs below 640 px',
    ]) {
      expect(doc, `doc has the "${heading}" rule`).toContain(heading);
    }
  });
});
