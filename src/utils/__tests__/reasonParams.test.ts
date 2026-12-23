import { describe, expect, it } from 'vitest';
import i18n from 'i18next';
import { safeReasonParams } from '../reasonParams';

describe('safeReasonParams', () => {
  it('keeps strings and finite numbers and drops everything else', () => {
    expect(safeReasonParams({ a: 'x', b: 2, c: Number.NaN, d: { z: 1 }, e: null })).toEqual({ a: 'x', b: 2 });
  });

  it('turns a list of category ids into their names so {{categoryIds}} is never left unfilled', () => {
    const params = safeReasonParams({ categoryIds: ['rights-and-responsibilities', 'symbols'] });
    expect(params.categoryIds).toBe('Rights and Responsibilities, Symbols');
  });

  it('falls back to the raw id for an unknown category and ignores non-string list items', () => {
    expect(safeReasonParams({ categoryIds: ['mystery', 3, 'holidays'] }).categoryIds).toBe('mystery, Holidays');
  });

  it('drops an empty list rather than rendering an empty string', () => {
    expect(safeReasonParams({ categoryIds: [] })).toEqual({});
  });

  it('lets i18next fill the interpolation from the result', () => {
    const text = i18n.createInstance();
    void text.init({ lng: 'en', resources: { en: { t: { x: 'New: {{categoryIds}}.' } } }, defaultNS: 't' });
    expect(text.t('x', safeReasonParams({ categoryIds: ['holidays'] }))).toBe('New: Holidays.');
  });
});
