import { afterEach, describe, expect, it } from 'vitest';

import { getEngineMode } from '../engineMode';

const original = process.env.RECOMMENDATION_ENGINE_MODE;

afterEach(() => {
  if (original === undefined) delete process.env.RECOMMENDATION_ENGINE_MODE;
  else process.env.RECOMMENDATION_ENGINE_MODE = original;
});

describe('getEngineMode', () => {
  it('is on by default', () => {
    delete process.env.RECOMMENDATION_ENGINE_MODE;
    expect(getEngineMode()).toBe('on');
  });

  it('treats only the explicit off value as the kill switch', () => {
    process.env.RECOMMENDATION_ENGINE_MODE = 'off';
    expect(getEngineMode()).toBe('off');
    process.env.RECOMMENDATION_ENGINE_MODE = 'shadow'; // retired value: engine stays on
    expect(getEngineMode()).toBe('on');
  });
});
