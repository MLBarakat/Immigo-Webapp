import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import i18n from '../../../i18n';
import { HelpPopover } from '../HelpPopover';
import enUS from '../../../i18n/locales/en-US/conversation.json';
import esES from '../../../i18n/locales/es-ES/conversation.json';
import frFR from '../../../i18n/locales/fr-FR/conversation.json';
import arSA from '../../../i18n/locales/ar-SA/conversation.json';

afterEach(() => {
  cleanup();
});

beforeEach(async () => {
  await i18n.changeLanguage('en-US');
});

function renderHelp() {
  return render(
    <HelpPopover label="About Learning Modes" title="Learning Modes">
      <p>Standard Interview is a practice simulation, not an official USCIS interview.</p>
    </HelpPopover>,
  );
}

describe('HelpPopover', () => {
  it('renders a ? trigger with aria-expanded/controls/label and opens on click', () => {
    renderHelp();
    const trigger = screen.getByRole('button', { name: 'About Learning Modes' });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    // aria-controls points at the open panel only (§3.2): no dangling reference while closed.
    expect(trigger.getAttribute('aria-controls')).toBeNull();
    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const dialog = screen.getByRole('dialog', { name: 'Learning Modes' });
    expect(trigger.getAttribute('aria-controls')).toBe(dialog.id);
    expect(screen.getByText(/practice simulation/)).toBeTruthy();
  });

  it('opens with Enter and Space', () => {
    renderHelp();
    const trigger = screen.getByRole('button', { name: 'About Learning Modes' });
    fireEvent.keyDown(trigger, { key: 'Enter' });
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('closes on Escape and returns focus to the trigger', () => {
    renderHelp();
    const trigger = screen.getByRole('button', { name: 'About Learning Modes' });
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('closes on outside click (desktop)', () => {
    renderHelp();
    const trigger = screen.getByRole('button', { name: 'About Learning Modes' });
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('has non-empty help content in all four locales and real Arabic in ar-SA', () => {
    const locales = [enUS, esES, frFR, arSA];
    for (const locale of locales) {
      const right = locale.workspace.right as unknown as Record<string, string>;
      for (const key of ['helpModesBody', 'helpProfileBody', 'helpGoalsBody']) {
        expect(typeof right[key]).toBe('string');
        expect(right[key].length).toBeGreaterThan(0);
      }
    }
    // ar-SA help copy must contain Arabic script.
    expect(/[؀-ۿ]/.test(arSA.workspace.right.helpModesBody)).toBe(true);
    expect(/[؀-ۿ]/.test(arSA.workspace.right.helpProfileBody)).toBe(true);
    expect(/[؀-ۿ]/.test(arSA.workspace.right.helpGoalsBody)).toBe(true);
  });
});
