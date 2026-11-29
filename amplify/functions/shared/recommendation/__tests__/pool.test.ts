// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { getBank, normalizeCategoryId } from '../bankAdapter';
import { resolvePool, resolveTestVersion } from '../pool';
import { answer, snapshot } from './fixtures';

describe('recommendation pool resolution', () => {
  it('resolves the test version in the specified order', () => {
    const explicit = snapshot(
      { n400FilingWindow: 'before_2025_10_20', learningProfileUpdatedAt: '2026-11-01T00:00:00.000Z' },
      { questionBankTestVersion: '2020', settingsUpdatedAt: '2026-11-02T00:00:00.000Z' },
    );
    expect(resolveTestVersion(explicit)).toBe('2020');

    const filingBefore = snapshot(
      { n400FilingWindow: 'before_2025_10_20' },
      { questionBankTestVersion: '2020', settingsUpdatedAt: '2026-10-01T00:00:00.000Z' },
    );
    expect(resolveTestVersion(filingBefore)).toBe('2008');

    expect(resolveTestVersion(snapshot({ n400FilingWindow: 'on_or_after_2025_10_20' }))).toBe('2020');
    expect(resolveTestVersion(snapshot({ n400FilingWindow: 'not_filed' }))).toBe('2020');
    expect(resolveTestVersion(snapshot())).toBe('2020');
    expect(resolveTestVersion(snapshot({}, { questionBankTestVersion: '2008' }))).toBe('2008');
  });

  it('keeps the stored version and asks for confirmation when filing is unsure', () => {
    const input = snapshot(
      { n400FilingWindow: 'unsure' },
      { questionBankTestVersion: '2008' },
    );
    const resolved = resolvePool(input, 'standard');
    expect(resolved.version).toBe('2008');
    expect(resolved.needsTestVersionConfirmation).toBe(true);
  });

  it('filters focus for Practice and Study but not Standard, using production categories', () => {
    const category = getBank('2020').categories[0];
    const input = snapshot({}, { learningGoal: category.title });
    const expectedIds = getBank('2020').items
      .filter((item) => item.studyCategoryId === normalizeCategoryId(category.title, '2020'))
      .map((item) => item.id);
    expect(expectedIds.length).toBeGreaterThan(0);

    expect(resolvePool(input, 'standard').items.map((item) => item.id)).toEqual(
      getBank('2020').items.map((item) => item.id),
    );
    expect(resolvePool(input, 'practice').items.map((item) => item.id)).toEqual(expectedIds);
    expect(resolvePool(input, 'study').items.map((item) => item.id)).toEqual(expectedIds);
  });

  it('counts jurisdiction-dependent items and requests a state when one is in the pool', () => {
    const expectedCount = getBank('2020').items.filter((item) => item.jurisdictionDependent).length;
    expect(expectedCount).toBeGreaterThan(0);

    const missingState = resolvePool(snapshot(), 'standard');
    expect(missingState.jurisdictionDependentCount).toBe(expectedCount);
    expect(missingState.needsLocationState).toBe(true);

    const withState = resolvePool(snapshot({}, { locationState: 'CA' }), 'standard');
    expect(withState.needsLocationState).toBe(false);
  });

  it('uses the special list only when the production bank has 20 asterisk items', () => {
    const valid = resolvePool(snapshot({ ageResidencyException: 'special_65_20' }), 'standard');
    expect(valid.kind).toBe('special_65_20');
    expect(valid.items).toHaveLength(20);
    expect(valid.items.every((item) => item.asterisk)).toBe(true);
    expect(resolvePool(snapshot({ ageResidencyException: 'none' }), 'standard').kind).toBe('full');
  });

  it('does not include degraded answers outside the version', () => {
    const input = snapshot({}, {}, [answer('foreign', '2026-11-27T00:00:00.000Z', { testVersion: '2008' })]);
    expect(input.gradedAnswers).toHaveLength(1);
    expect(resolvePool(input, 'standard').items.length).toBe(128);
  });
});
