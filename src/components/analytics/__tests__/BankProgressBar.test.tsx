import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BankProgressBar } from '../BankProgressBar';

describe('BankProgressBar', () => {
  it('exposes the same recorded counts in its accessible label and visible legend', () => {
    render(
      <BankProgressBar
        correct={7}
        partial={2}
        incorrect={1}
        ungraded={118}
        bankTotal={128}
        attempts={12}
        capped={false}
        cappedLabel="Evidence capped"
        labels={{ correct: 'correct', partial: 'partial', incorrect: 'incorrect', ungraded: 'ungraded', graded: 'graded', attempts: 'attempts', unavailable: 'bank size unavailable' }}
      />,
    );

    expect(screen.getByRole('img', { name: '7 correct · 2 partial · 1 incorrect · 10 / 128 graded · 12 attempts' })).not.toBeNull();
    expect(screen.getByText('7 correct · 2 partial · 1 incorrect · 10 / 128 graded')).not.toBeNull();
  });
});
