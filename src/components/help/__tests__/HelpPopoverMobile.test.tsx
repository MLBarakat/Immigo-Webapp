import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HelpPopover } from '../HelpPopover';

// Force the mobile branch (< 768px): the bottom sheet, with a focus trap and scroll lock.
vi.mock('../../../hooks/useMediaQuery', () => ({ default: () => false }));

afterEach(() => {
  cleanup();
  document.body.style.overflow = '';
});

function renderMobile() {
  return render(
    <HelpPopover label="About Learning Goals" title="Learning Goals" structured={{ purpose: 'Focus areas and a target.' }} />,
  );
}

describe('HelpPopover mobile bottom sheet (T-1.17)', () => {
  it('opens a modal sheet marked as a help sheet, and locks body scroll while open', () => {
    renderMobile();
    fireEvent.click(screen.getByRole('button', { name: 'About Learning Goals' }));
    const sheet = screen.getByRole('dialog', { name: 'Learning Goals' });
    expect(sheet.getAttribute('aria-modal')).toBe('true');
    expect(sheet.hasAttribute('data-help-popover')).toBe(true);
    expect(document.body.style.overflow).toBe('hidden');
  });

  it('restores body scroll and returns focus when closed with the close button', () => {
    renderMobile();
    const trigger = screen.getByRole('button', { name: 'About Learning Goals' });
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(trigger);
  });

  it('a scrim tap closes the sheet without moving focus', () => {
    renderMobile();
    const trigger = screen.getByRole('button', { name: 'About Learning Goals' });
    fireEvent.click(trigger);
    const scrim = screen.getByRole('presentation');
    fireEvent.click(scrim);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).not.toBe(trigger);
  });
});
