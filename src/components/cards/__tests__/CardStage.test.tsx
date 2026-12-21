import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CardStage } from '../CardStage';

afterEach(() => cleanup());

const chat = <div data-testid="chat">Chat behind the card</div>;

const card = (
  <div data-testid="stage-card-inner">
    <h2 data-card-heading id="card-heading">Card heading</h2>
    <p data-p="2">Body content</p>
    <p data-p="3">Optional detail</p>
  </div>
);

describe('CardStage', () => {
  it('renders the plain chat with no card', () => {
    render(<CardStage card={null} chat={chat} />);
    expect(screen.getByTestId('card-stage').getAttribute('data-mode')).toBe('none');
    expect(screen.getByTestId('card-stage-chat').getAttribute('aria-hidden')).toBeNull();
    expect(screen.queryByTestId('card-stage-card')).toBeNull();
  });

  it('blurs the chat and shows a scrim when a card opens', () => {
    render(<CardStage card={card} chat={chat} onDismiss={() => {}} />);

    expect(screen.getByTestId('card-stage-chat').getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByTestId('card-stage-scrim')).toBeDefined();
    expect(screen.getByTestId('card-stage-card')).toBeDefined();
    expect(screen.getByTestId('card-stage-chat').style.filter).toContain('blur');
  });

  it('clears the chat blur and scrim when the card closes', () => {
    const { rerender } = render(<CardStage card={card} chat={chat} onDismiss={() => {}} />);
    expect(screen.getByTestId('card-stage-chat').style.filter).toContain('blur');

    rerender(<CardStage card={null} chat={chat} />);

    expect(screen.getByTestId('card-stage-chat').style.filter).toBe('');
    expect(screen.queryByTestId('card-stage-scrim')).toBeNull();
    expect(screen.getByTestId('card-stage-chat').getAttribute('aria-hidden')).toBeNull();
    expect((screen.getByTestId('card-stage-chat') as HTMLElement & { inert?: boolean }).inert).toBe(false);
  });

  it('dismisses on Escape when onDismiss is provided', () => {
    const onDismiss = vi.fn();
    render(<CardStage card={card} chat={chat} onDismiss={onDismiss} />);
    fireEvent.keyDown(screen.getByTestId('card-stage'), { key: 'Escape' });
    expect(onDismiss).toHaveBeenCalled();
  });

  it('does not dismiss on Escape when onDismiss is not provided', () => {
    const onDismiss = vi.fn();
    render(<CardStage card={card} chat={chat} />);
    fireEvent.keyDown(screen.getByTestId('card-stage'), { key: 'Escape' });
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('focuses the card heading on open', () => {
    const focused: HTMLElement[] = [];
    const original = HTMLElement.prototype.focus;
    HTMLElement.prototype.focus = function (this: HTMLElement) {
      focused.push(this);
    };
    try {
      render(<CardStage card={card} chat={chat} onDismiss={() => {}} />);
      const heading = document.getElementById('card-heading') as HTMLElement | null;
      expect(heading).not.toBeNull();
      expect(focused).toContain(heading);
    } finally {
      HTMLElement.prototype.focus = original;
    }
  });

  it('returns focus to the composer when the card closes', () => {
    const focused: HTMLElement[] = [];
    const original = HTMLElement.prototype.focus;
    HTMLElement.prototype.focus = function (this: HTMLElement) {
      focused.push(this);
    };
    const composerRef = { current: null as HTMLTextAreaElement | null };

    const { rerender } = render(
      <>
        <textarea
          data-testid="composer"
          ref={el => {
            composerRef.current = el as HTMLTextAreaElement | null;
          }}
        />
        <CardStage
          card={card}
          chat={chat}
          composerRef={composerRef as React.RefObject<HTMLTextAreaElement>}
          onDismiss={() => {}}
        />
      </>,
    );
    expect(focused).toContain(document.getElementById('card-heading') as HTMLElement);
    focused.length = 0;

    rerender(
      <>
        <textarea
          data-testid="composer"
          ref={el => {
            composerRef.current = el as HTMLTextAreaElement | null;
          }}
        />
        <CardStage card={null} chat={chat} composerRef={composerRef as React.RefObject<HTMLTextAreaElement>} />
      </>,
    );
    expect(focused).toContain(composerRef.current);

    HTMLElement.prototype.focus = original;
  });

  it('is centred at tier 0 when the card fits the stage', async () => {
    const measure = (el: HTMLElement) =>
      el.getAttribute('data-testid') === 'card-stage-card' ? 200 : 624;
    render(<CardStage card={card} chat={chat} measure={measure} cardKey="a" />);
    await waitFor(() => {
      expect(screen.getByTestId('card-stage').getAttribute('data-tier')).toBe('0');
      expect(screen.getByTestId('card-stage').getAttribute('data-mode')).toBe('center');
    });
  });

  it('escalates to tier 2, fills, and reports overflow when the card is taller than the stage', async () => {
    const measure = (el: HTMLElement) =>
      el.getAttribute('data-testid') === 'card-stage-card' ? 700 : 624;
    render(<CardStage card={card} chat={chat} measure={measure} cardKey="a" />);
    await waitFor(() => {
      expect(screen.getByTestId('card-stage').getAttribute('data-tier')).toBe('2');
      expect(screen.getByTestId('card-stage').getAttribute('data-mode')).toBe('fill');
      expect(screen.getByTestId('card-stage').getAttribute('data-overflow')).toBe('true');
      // A card that fills the stage blurs the chat exactly like a centred one.
      expect(screen.getByTestId('card-stage-chat').style.filter).toContain('blur');
      expect(screen.getByTestId('card-stage-scrim')).toBeDefined();
    });
  });
});
