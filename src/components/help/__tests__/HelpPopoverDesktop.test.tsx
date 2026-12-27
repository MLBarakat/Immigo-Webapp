import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '../../../i18n';
import { HelpPopover, type HelpPopoverStructuredContent } from '../HelpPopover';

// Force the desktop branch (>= 768px): non-modal anchored popover, focus stays on trigger.
vi.mock('../../../hooks/useMediaQuery', () => ({ default: () => true }));

afterEach(() => {
  cleanup();
});

beforeEach(async () => {
  await i18n.changeLanguage('en-US');
});

const structured: HelpPopoverStructuredContent = {
  purpose: 'Controls how you practice.',
  options: [
    { label: 'Standard Interview', meaning: 'A timed, scored mock.' },
    { label: 'Practice Mode', meaning: 'Drills with feedback.' },
  ],
  whenToUse: 'Pick the mode for your next session.',
  goodToKnow: 'Changes apply to future sessions.',
};

function renderDesktop() {
  return render(
    <HelpPopover label="About Learning Modes" title="Learning Modes" structured={structured} />,
  );
}

describe('HelpPopover desktop keyboard reading order (T-1.17)', () => {
  it('keeps focus on the trigger and links aria-controls to the labelled non-modal dialog', () => {
    renderDesktop();
    const trigger = screen.getByRole('button', { name: 'About Learning Modes' });
    trigger.focus();
    fireEvent.click(trigger);

    expect(document.activeElement).toBe(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(trigger.getAttribute('aria-haspopup')).toBe('dialog');
    const dialog = screen.getByRole('dialog', { name: 'Learning Modes' });
    expect(trigger.getAttribute('aria-controls')).toBe(dialog.id);
    expect(dialog.getAttribute('aria-modal')).toBeNull();
    expect(dialog.parentElement).toBe(document.body);
    expect(trigger.parentElement?.contains(dialog)).toBe(false);
  });

  it('orders the dialog content for reading and leaves Tab untrapped', () => {
    renderDesktop();
    fireEvent.click(screen.getByRole('button', { name: 'About Learning Modes' }));
    const dialog = screen.getByRole('dialog', { name: 'Learning Modes' });

    expect(within(dialog).getByRole('heading', { name: 'Learning Modes' })).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Close' })).toBeTruthy();
    const readingOrder = Array.from(dialog.querySelectorAll('h3, button, p')).map((element) =>
      (element.getAttribute('aria-label') ?? element.textContent ?? '').trim(),
    );
    expect(readingOrder).toEqual([
      'Learning Modes',
      'Close',
      'Controls how you practice.',
      'Options',
      'Standard Interview',
      'A timed, scored mock.',
      'Practice Mode',
      'Drills with feedback.',
      'When to use it',
      'Pick the mode for your next session.',
      'Good to know',
      'Changes apply to future sessions.',
    ]);

    const tabEvent = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    document.dispatchEvent(tabEvent);
    expect(tabEvent.defaultPrevented).toBe(false);
  });

  it('closes on Escape and the close button returning focus to the trigger; outside click leaves focus', () => {
    renderDesktop();
    const trigger = screen.getByRole('button', { name: 'About Learning Modes' });
    const outside = document.createElement('button');
    outside.textContent = 'Outside';
    document.body.appendChild(outside);

    trigger.focus();
    fireEvent.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'Learning Modes' });
    expect(dialog).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    fireEvent.click(trigger);
    outside.focus();
    fireEvent.mouseDown(outside);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(outside);
    outside.remove();
  });
});
