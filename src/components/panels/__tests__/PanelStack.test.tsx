import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PanelStack } from '../PanelStack';

afterEach(cleanup);

describe('PanelStack (T1.1)', () => {
  it('inserts exactly one separator between adjacent rendered sections and none at the ends', () => {
    const { container } = render(
      <PanelStack>
        <div data-testid="first" />
        {false}
        {null}
        <div data-testid="second" />
        <div data-testid="third" />
      </PanelStack>,
    );

    const separators = Array.from(container.querySelectorAll('[role="separator"]'));
    expect(separators).toHaveLength(2);
    expect(separators[0].getAttribute('aria-hidden')).toBe('true');
    expect(separators[0].className).toContain('my-3');
    expect(separators[0].className).toContain('border-t');

    expect(separators[0].previousElementSibling?.getAttribute('data-testid')).toBe('first');
    expect(separators[0].nextElementSibling?.getAttribute('data-testid')).toBe('second');
    expect(separators[1].previousElementSibling?.getAttribute('data-testid')).toBe('second');
    expect(separators[1].nextElementSibling?.getAttribute('data-testid')).toBe('third');
  });

  it('renders no separators when every child is hidden', () => {
    const { container } = render(
      <PanelStack>
        {false}
        {null}
        {undefined}
      </PanelStack>,
    );

    expect(container.querySelectorAll('[role="separator"]')).toHaveLength(0);
  });

  it('renders no separator for a single section', () => {
    const { container } = render(
      <PanelStack>
        <div data-testid="only" />
      </PanelStack>,
    );

    expect(container.querySelectorAll('[role="separator"]')).toHaveLength(0);
  });
});
