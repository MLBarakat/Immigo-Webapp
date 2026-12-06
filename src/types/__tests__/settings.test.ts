// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { resolveIncludeEnglishSimulation } from '../settings';

describe('resolveIncludeEnglishSimulation (D4a)', () => {
  it('respects an explicit saved true', () => {
    expect(resolveIncludeEnglishSimulation(true, null)).toBe(true);
  });

  it('respects an explicit saved false', () => {
    expect(resolveIncludeEnglishSimulation(false, null)).toBe(false);
  });

  it('prefers a saved value over a legacy local fallback', () => {
    expect(resolveIncludeEnglishSimulation(true, 'false')).toBe(true);
    expect(resolveIncludeEnglishSimulation(false, 'true')).toBe(false);
  });

  it('migrates a legacy local value when the DB value is null', () => {
    expect(resolveIncludeEnglishSimulation(null, 'true')).toBe(true);
    expect(resolveIncludeEnglishSimulation(null, 'false')).toBe(false);
  });

  it('defaults on when nothing has ever been saved', () => {
    expect(resolveIncludeEnglishSimulation(null, null)).toBe(true);
    expect(resolveIncludeEnglishSimulation(undefined, null)).toBe(true);
  });
});
