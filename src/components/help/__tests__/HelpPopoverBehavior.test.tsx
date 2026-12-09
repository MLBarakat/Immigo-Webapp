import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import i18n from '../../../i18n';
import { HelpPopover, type HelpPopoverStructuredContent } from '../HelpPopover';
import { closeAllHelpPopovers, registerHelpPopover } from '../helpPopoverRegistry';

afterEach(() => {
  cleanup();
});

beforeEach(async () => {
  await i18n.changeLanguage('en-US');
});

const structured = {
  purpose: 'Controls how you practice.',
  options: [
    { label: 'Standard Interview', meaning: 'A timed, scored mock.' },
    { label: 'Practice Mode', meaning: 'Drills with feedback.' },
  ],
  whenToUse: 'Pick the mode for your next session.',
  goodToKnow: 'Changes apply to future sessions.',
};

function renderStructured(extra?: { structured?: HelpPopoverStructuredContent }) {
  return render(
    <>
      <HelpPopover label="About Learning Modes" title="Learning Modes" structured={extra?.structured ?? structured} />
      <button type="button">Outside</button>
    </>,
  );
}

describe('HelpPopover structured content (T-1.19 / D-9)', () => {
  it('renders purpose, options, when to use it and good to know, with localized section labels', () => {
    renderStructured();
    fireEvent.click(screen.getByRole('button', { name: 'About Learning Modes' }));
    expect(screen.getByText('Controls how you practice.')).toBeTruthy();
    expect(screen.getByText('Options')).toBeTruthy();
    expect(screen.getByText('Standard Interview')).toBeTruthy();
    expect(screen.getByText('When to use it')).toBeTruthy();
    expect(screen.getByText('Good to know')).toBeTruthy();
  });

  it('never renders a literal 0 for an empty options list', () => {
    renderStructured({ structured: { purpose: 'Only a purpose.', options: [] } });
    fireEvent.click(screen.getByRole('button', { name: 'About Learning Modes' }));
    expect(screen.getByText('Only a purpose.')).toBeTruthy();
    expect(screen.queryByText('0')).toBeNull();
    expect(screen.queryByText('Options')).toBeNull();
  });

  it('keeps options in div/p pairs, never a paragraph inside a paragraph', () => {
    const { container } = renderStructured();
    fireEvent.click(screen.getByRole('button', { name: 'About Learning Modes' }));
    expect(container.ownerDocument.querySelectorAll('p p')).toHaveLength(0);
  });

  it('localizes the labels and the close control in ar-SA', async () => {
    await i18n.changeLanguage('ar-SA');
    renderStructured();
    fireEvent.click(screen.getByRole('button', { name: 'About Learning Modes' }));
    expect(screen.getByText('الخيارات')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'إغلاق' })).toBeTruthy();
  });

  it('uses the English close label in en-US', () => {
    renderStructured();
    fireEvent.click(screen.getByRole('button', { name: 'About Learning Modes' }));
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();
  });
});

describe('HelpPopover trigger and close rules (T-1.17)', () => {
  it('has a 44 px hit area (visual size can stay smaller)', () => {
    renderStructured();
    const trigger = screen.getByRole('button', { name: 'About Learning Modes' });
    expect(trigger.className).toContain('h-11');
    expect(trigger.className).toContain('w-11');
  });

  it('an outside click closes it without moving focus', () => {
    renderStructured();
    const trigger = screen.getByRole('button', { name: 'About Learning Modes' });
    fireEvent.click(trigger);
    const outside = screen.getByRole('button', { name: 'Outside' });
    outside.focus();
    fireEvent.mouseDown(outside);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(outside);
  });

  it('Escape closes and returns focus to the trigger', () => {
    renderStructured();
    const trigger = screen.getByRole('button', { name: 'About Learning Modes' });
    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.activeElement).toBe(trigger);
  });

  it('the close button closes and returns focus to the trigger', () => {
    renderStructured();
    const trigger = screen.getByRole('button', { name: 'About Learning Modes' });
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('closes when the shared close-all signal fires (panel or section collapse, modal open)', () => {
    renderStructured();
    fireEvent.click(screen.getByRole('button', { name: 'About Learning Modes' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    act(() => closeAllHelpPopovers());
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('help popover registry', () => {
  it('closeAllHelpPopovers calls every registered closer, and unregister removes one', () => {
    const calls: string[] = [];
    const unregisterA = registerHelpPopover(() => calls.push('a'));
    registerHelpPopover(() => calls.push('b'));
    closeAllHelpPopovers();
    expect(calls.sort()).toEqual(['a', 'b']);
    unregisterA();
    calls.length = 0;
    closeAllHelpPopovers();
    expect(calls).toEqual(['b']);
  });
});
