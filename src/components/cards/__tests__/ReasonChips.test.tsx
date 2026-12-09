import { render, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ReasonChips } from '../ReasonChips';

afterEach(() => {
  cleanup();
});

describe('ReasonChips', () => {
  it('renders one chip per reason when its i18n key exists', () => {
    const reasons = [
      { code: 'PROFILE_NEW_TO_CIVICS', params: {} },
      { code: 'GOAL_ENGLISH', params: {} },
    ];
    const { container } = render(<ReasonChips reasons={reasons} />);

    const chips = Array.from(container.querySelectorAll('button'));
    expect(chips.length).toBe(2);
    expect(chips[0].textContent).toContain("You told us civics is new for you.");
    expect(chips[1].textContent).toContain("Your goal is to practice English.");
  });

  it('omits a chip when its i18n key does not exist', () => {
    const reasons = [
      { code: 'PROFILE_NEW_TO_CIVICS', params: {} },
      { code: 'NONEXISTENT_REASON_CODE', params: {} },
    ];
    const { container } = render(<ReasonChips reasons={reasons} />);

    const chips = Array.from(container.querySelectorAll('button'));
    expect(chips.length).toBe(1);
    expect(chips[0].textContent).toContain("You told us civics is new for you.");
  });

  it('renders nothing when there are no reasons', () => {
    const { container } = render(<ReasonChips reasons={[]} />);

    expect(container.querySelectorAll('button')).toHaveLength(0);
  });
});
