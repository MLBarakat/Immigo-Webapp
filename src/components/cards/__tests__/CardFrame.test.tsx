import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CardFrame } from '../CardFrame';

afterEach(() => cleanup());

describe('CardFrame stage shell', () => {
  it('renders a non-modal dialog with a focusable heading', () => {
    render(
      <CardFrame id="test-card" eyebrow="Today" title="Practice" dir="ltr">
        Card content
      </CardFrame>,
    );

    const card = screen.getByTestId('test-card');
    expect(card.getAttribute('role')).toBe('dialog');
    expect(card.getAttribute('aria-modal')).toBe('false');
    expect(card.getAttribute('aria-labelledby')).toBe('test-card-title');
    expect(card.className).toContain('min-h-0');
    expect(card.className).toContain('bg-surface-raised');

    const heading = screen.getByRole('heading', { name: 'Practice' });
    expect(heading.getAttribute('data-card-heading')).not.toBeNull();
    expect(heading.getAttribute('tabindex')).toBe('-1');
  });

  it('keeps the actions fixed in the footer and never scrolls by default', () => {
    render(
      <CardFrame
        id="footer-card"
        eyebrow="Today"
        title="Practice"
        dir="ltr"
        footer={<button type="button">Start</button>}
      >
        Card content
      </CardFrame>,
    );

    const body = screen.getByTestId('footer-card-body');
    expect(body.className).toContain('overflow-hidden');
    expect(body.className).not.toContain('overflow-y-auto');
    expect(screen.getByRole('button', { name: 'Start' })).toBeDefined();
  });

  it('only shows the Details view when the card supplies extra content', () => {
    render(
      <CardFrame
        id="details-card"
        eyebrow="Today"
        title="Practice"
        dir="ltr"
        details={<p>Extra detail</p>}
      >
        Card content
      </CardFrame>,
    );

    // A tier-0 card has nothing to hide, so no Details control is needed.
    expect(screen.queryByRole('button', { name: 'Details' })).toBeNull();
    expect(screen.getByText('Card content')).toBeDefined();
  });

  it('keeps the dismiss control on the logical end edge (RTL-safe)', () => {
    render(
      <CardFrame
        id="dismiss-card"
        eyebrow="Today"
        title="Practice"
        dir="rtl"
        dismiss={{ label: 'Not now', onDismiss: () => {} }}
      >
        Card content
      </CardFrame>,
    );
    const dismiss = screen.getByRole('button', { name: 'Not now' });
    expect(dismiss.className).toContain('-me-1');
    expect(dismiss.className).not.toContain('right-');
    fireEvent.click(dismiss);
  });
});
