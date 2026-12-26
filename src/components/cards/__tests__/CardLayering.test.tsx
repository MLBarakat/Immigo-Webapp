import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CardFrame } from '../CardFrame';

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
