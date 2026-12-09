import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CardFrame } from '../CardFrame';

afterEach(() => cleanup());

describe('CardFrame responsive layout', () => {
  it('centers a distinct, max-width desktop card surface', () => {
    render(<CardFrame id="test-card" eyebrow="Today" title="Practice" dir="ltr">Card content</CardFrame>);

    const card = screen.getByTestId('test-card');
    expect(card.className).toContain('mx-auto');
    expect(card.className).toContain('w-full');
    expect(card.className).toContain('max-w-3xl');
    expect(card.className).toContain('bg-star-white');
    expect(card.className).toContain('shadow-md');
    expect(card.className).toContain('border');
  });

  it('uses a compact mobile treatment when conversation history is present', () => {
    render(<CardFrame id="compact-card" eyebrow="Today" title="Practice" dir="ltr" compact>Card content</CardFrame>);

    // The island no longer overlaps the card on mobile, so the top-padding hack is gone (§3.2).
    expect(screen.getByTestId('compact-card').className).not.toContain('max-sm:pt-16');
  });
});
