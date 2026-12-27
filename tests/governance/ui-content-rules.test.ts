import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * Phase 4 content and microcopy rules (plan §8.4, GAP-13).
 *
 * Locks that docs/GLOSSARY.md (extended, not replaced) states the content
 * rules every learner-facing surface must follow. It does not approve any
 * copy change; gated copy findings are reported as open questions.
 */

const root = resolve(__dirname, '../..');
const glossaryPath = resolve(root, 'docs/GLOSSARY.md');

const glossary = existsSync(glossaryPath)
  ? readFileSync(glossaryPath, 'utf8')
  : '';

describe('Phase 4 content and microcopy rules', () => {
  it('requires docs/GLOSSARY.md to exist', () => {
    expect(existsSync(glossaryPath), 'docs/GLOSSARY.md must exist').toBe(true);
  });

  it('states the sentence case rule', () => {
    expect(glossary, 'glossary states sentence case').toMatch(/sentence.case/i);
  });

  it('states the button verb rules', () => {
    expect(glossary, 'glossary states button verb rules').toMatch(
      /button.verb/i,
    );
  });

  it('states the error message shape', () => {
    const lower = glossary.toLowerCase();
    for (const phrase of [
      'what happened',
      'what is preserved',
      'what to do',
    ]) {
      expect(lower, `glossary states error shape "${phrase}"`).toContain(
        phrase,
      );
    }
  });

  it('states the empty-state shape', () => {
    expect(glossary, 'glossary states empty-state shape').toMatch(
      /empty.state/i,
    );
  });

  it('states the reading-level target', () => {
    expect(glossary, 'glossary states reading level target').toMatch(
      /reading.level/i,
    );
  });

  it('lists banned and retired terms', () => {
    const lower = glossary.toLowerCase();
    for (const phrase of [
      'banned',
      'retired terms',
      'mastered',
      'category',
      'pool',
      'topic',
    ]) {
      expect(lower, `glossary mentions "${phrase}"`).toContain(phrase);
    }
  });

  it('states locale length-budget rules per component', () => {
    for (const phrase of [
      'locale',
      'length budget',
      'component',
      'clip',
    ]) {
      expect(glossary, `glossary states locale rule "${phrase}"`).toContain(
        phrase,
      );
    }
  });

  it('does not invent new terms, variants, components, or copy', () => {
    // Content rules are descriptive; they must not prescribe new learner-facing
    // wording. Any such addition is a gated copy change (§19.2).
    expect(glossary, 'glossary does not add new copy').not.toMatch(
      /new term|invented term|new component/i,
    );
  });

  it('keeps the existing retired-term locale test as the cheap objective gate', () => {
    const testPath = resolve(
      root,
      'src/i18n/__tests__/retiredTerms.test.ts',
    );
    expect(existsSync(testPath), 'retiredTerms.test.ts must exist').toBe(true);
  });
});
