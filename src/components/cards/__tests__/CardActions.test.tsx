import { render, screen, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CardActions } from '../CardActions';

afterEach(() => {
  cleanup();
});

const primary = {
  label: 'Primary action',
  onClick: () => {},
};
const secondary = {
  label: 'Secondary action',
  onClick: () => {},
};
const dismiss = {
  label: 'Dismiss',
  onClick: () => {},
};

describe('CardActions', () => {
  it('T15: renders primary → secondary → dismiss in document order', () => {
    render(<CardActions primary={primary} secondary={secondary} dismiss={dismiss} dir="ltr" />);

    const buttons = screen.getAllByRole('button');
    expect(buttons.map(b => b.textContent)).toEqual([
      'Primary action',
      'Secondary action',
      'Dismiss',
    ]);
  });

  it('T15: has 44px touch target classes on every button', () => {
    render(<CardActions primary={primary} secondary={secondary} dismiss={dismiss} dir="ltr" />);

    for (const button of screen.getAllByRole('button')) {
      const classes = button.getAttribute('class') ?? '';
      expect(classes).toContain('min-h-11');
    }
  });

  it('T15: stacks actions on mobile (flex-col at base)', () => {
    render(<CardActions primary={primary} secondary={secondary} dismiss={dismiss} dir="ltr" />);

    const container = screen.getByTestId('card-actions');
    const classes = container.getAttribute('class') ?? '';
    expect(classes).toContain('flex-col');
    expect(classes).toContain('sm:flex-row');
  });

  it('T15: dismiss uses aria-label from locale label', () => {
    render(<CardActions primary={primary} dismiss={dismiss} dir="ltr" />);

    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeDefined();
  });
});
