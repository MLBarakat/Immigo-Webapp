import { describe, expect, it } from 'vitest';
import { loadBankAnswers } from '../banks';

describe('STT eval bank answers', () => {
  it('loads acceptable answers from both the 2008 and 2020 civics banks', () => {
    const answers = loadBankAnswers();
    expect(answers.size).toBe(228);
    expect(answers.get('2008-001')).toContain('the Constitution');
    expect(answers.get('2008-100')?.length).toBeGreaterThan(0);
    expect(answers.get('q-001')).toContain('Republic');
    expect(answers.get('q-128')?.length).toBeGreaterThan(0);
  });
});
