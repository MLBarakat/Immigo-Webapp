// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { allItems } from '../turn/bank';
import {
  ALL_FOCUS_AREAS,
  filterItemsByFocus,
  focusCategoryLabel,
  focusedItems,
  normalizeFocusCategoryId,
  parseFocusGoal,
  serializeFocusGoal,
} from '../turn/focus';

describe('Practice/Study focus areas', () => {
  it('normalises the 2008 bank category slugs to the app focus ids', () => {
    expect(normalizeFocusCategoryId('the-1800s', '2008')).toBe('1800s');
    expect(normalizeFocusCategoryId('recent-american-history', '2008')).toBe('recent-history');
    expect(normalizeFocusCategoryId('The 1800s', '2008')).toBe('1800s');
    expect(normalizeFocusCategoryId('not-a-category', '2008')).toBeNull();
  });

  it('maps the 2008 Principles category and Geography to the 2020 official list', () => {
    expect(normalizeFocusCategoryId('principles-of-american-democracy', '2020')).toBe(
      'principles-of-american-government',
    );
    expect(normalizeFocusCategoryId('Principles of American Democracy', '2020')).toBe(
      'principles-of-american-government',
    );

    const parsed = parseFocusGoal('Geography', '2020');
    expect(parsed.all).toBe(false);
    expect(parsed.categoryIds).toEqual(['symbols', 'recent-history']);
    expect(parsed.labels).toEqual([
      'Symbols',
      'Recent American History and Other Important Historical Information',
    ]);

    // The 2008 bank still has Geography as its own official category.
    expect(parseFocusGoal('Geography', '2008').categoryIds).toEqual(['geography']);
  });

  it('parses a saved 2008 goal into selector ids and labels', () => {
    const parsed = parseFocusGoal('The 1800s; Recent American History', '2008');

    expect(parsed.all).toBe(false);
    expect(parsed.categoryIds).toEqual(['1800s', 'recent-history']);
    expect(parsed.labels).toEqual(['The 1800s', 'Recent American History']);
  });

  it('treats the exact All sentinel, an empty goal, and unknown free text as All', () => {
    expect(parseFocusGoal(ALL_FOCUS_AREAS, '2020').all).toBe(true);
    expect(parseFocusGoal('', '2020').all).toBe(true);
    expect(parseFocusGoal('Practice with my neighbour', '2020')).toEqual({
      all: true,
      categoryIds: [],
      labels: [],
    });
  });

  it('serialises with the active bank labels and the exact All sentinel', () => {
    expect(serializeFocusGoal(['1800s'], false, '2008')).toBe('The 1800s');
    expect(serializeFocusGoal(['1800s'], false, '2020')).toBe('1800s');
    expect(serializeFocusGoal(['1800s'], true, '2020')).toBe(ALL_FOCUS_AREAS);
    expect(focusCategoryLabel('recent-history', '2008')).toBe('Recent American History');
  });

  it('filters the bank to the selected focus and falls back to the whole bank', () => {
    const filtered = filterItemsByFocus(allItems('2020'), ['symbols']);
    expect(filtered.length).toBeGreaterThan(0);
    for (const item of filtered) {
      expect(normalizeFocusCategoryId(item.studyCategoryId, '2020')).toBe('symbols');
    }
    expect(focusedItems('2020', ['not-a-category'])).toHaveLength(allItems('2020').length);
  });
});
