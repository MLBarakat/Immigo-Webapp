import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CardFrame } from '../CardFrame';
import { CardActions } from '../CardActions';

afterEach(() => {
  cleanup();
});

describe('card shell layering and scroll ownership (T-1.15 / T-1.16)', () => {
  it('the card no longer reserves top space for the status island (max-sm:pt-16 removed)', () => {
    render(<CardFrame id="compact-card" eyebrow="Today" title="Practice" dir="ltr">Card content</CardFrame>);
    const card = screen.getByTestId('compact-card');
    expect(card.className).not.toContain('max-sm:pt-16');
  });

  it('the card is a shrinkable flex column whose body does not scroll by default', () => {
    render(<CardFrame id="owner-card" eyebrow="Today" title="Practice" dir="ltr">Card content</CardFrame>);
    const card = screen.getByTestId('owner-card');
    expect(card.className).toContain('min-h-0');
    expect(card.className).toContain('overflow-hidden');
    const body = screen.getByTestId('owner-card-body');
    expect(body.className).toContain('overflow-hidden');
    expect(body.className).not.toContain('overflow-y-auto');
    expect(body.className).toContain('min-h-0');
    expect(body.className).toContain('flex-1');
  });

  it('the dismiss control uses the logical end edge (RTL-safe), not a physical right edge', () => {
    render(
      <CardFrame id="dismiss-card" eyebrow="Today" title="Practice" dir="rtl" dismiss={{ label: 'Not now', onDismiss: vi.fn() }}>
        Card content
      </CardFrame>,
    );
    const dismiss = screen.getByRole('button', { name: 'Not now' });
    expect(dismiss.className).toContain('-me-1');
    expect(dismiss.className).not.toContain('right-3');
  });
});

describe('card action row (T-1.16)', () => {
  it('stays reachable at the bottom of a scrolling card body', () => {
    render(
      <CardActions
        primary={{ label: 'Start practice', onClick: vi.fn() }}
        dismiss={{ label: 'Not now', onClick: vi.fn() }}
        dir="ltr"
      />,
    );
    const row = screen.getByRole('button', { name: 'Start practice' }).parentElement!.parentElement!;
    expect(row.className).toContain('sticky');
    expect(row.className).toContain('bottom-0');
  });
});
