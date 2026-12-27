import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LanguageSelector } from '../LanguageSelector';

afterEach(cleanup);

function renderSelector(currentLanguageCode = 'en-US') {
  const onLanguageChange = vi.fn();
  render(
    <LanguageSelector
      currentLanguageCode={currentLanguageCode}
      onLanguageChange={onLanguageChange}
    />,
  );
  const trigger = screen.getByRole('button', { name: /select language/i });
  return { onLanguageChange, trigger };
}

describe('LanguageSelector keyboard navigation', () => {
  it('opens the menu with ArrowDown and focuses the selected language', () => {
    const { trigger } = renderSelector('es-ES');
    trigger.focus();

    fireEvent.keyDown(trigger, { key: 'ArrowDown' });

    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const items = screen.getAllByRole('menuitem');
    expect(items).toHaveLength(4);
    expect(document.activeElement).toBe(items[1]);
    expect(items[1].getAttribute('tabindex')).toBe('0');
    expect(items[0].getAttribute('tabindex')).toBe('-1');
  });

  it('moves focus with ArrowDown/ArrowUp/Home/End and updates roving tabindex', () => {
    const { trigger } = renderSelector('en-US');
    trigger.focus();
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });

    const items = screen.getAllByRole('menuitem');
    expect(document.activeElement).toBe(items[0]);

    fireEvent.keyDown(items[0], { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[1]);
    expect(items[1].getAttribute('tabindex')).toBe('0');
    expect(items[0].getAttribute('tabindex')).toBe('-1');

    fireEvent.keyDown(items[1], { key: 'ArrowUp' });
    expect(document.activeElement).toBe(items[0]);

    fireEvent.keyDown(items[0], { key: 'End' });
    expect(document.activeElement).toBe(items[3]);
    expect(items[3].getAttribute('tabindex')).toBe('0');
    expect(items[0].getAttribute('tabindex')).toBe('-1');

    fireEvent.keyDown(items[3], { key: 'Home' });
    expect(document.activeElement).toBe(items[0]);
  });

  it('clamps arrow navigation at the ends of the menu', () => {
    const { trigger } = renderSelector('en-US');
    trigger.focus();
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });

    const items = screen.getAllByRole('menuitem');
    fireEvent.keyDown(items[0], { key: 'ArrowUp' });
    expect(document.activeElement).toBe(items[0]);

    fireEvent.keyDown(items[0], { key: 'End' });
    fireEvent.keyDown(items[3], { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[3]);
  });

  it('closes with Escape and returns focus to the trigger', () => {
    const { trigger } = renderSelector('en-US');
    trigger.focus();
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    const items = screen.getAllByRole('menuitem');

    fireEvent.keyDown(items[0], { key: 'Escape' });

    expect(screen.queryByRole('menu')).toBeNull();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
  });

  it('selects a language from a menuitem and closes the menu', () => {
    const { onLanguageChange, trigger } = renderSelector('en-US');
    trigger.focus();
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    const items = screen.getAllByRole('menuitem');

    fireEvent.click(items[2]);

    expect(onLanguageChange).toHaveBeenCalledWith('fr-FR');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('toggles the menu with Enter and Space on the trigger', () => {
    const { trigger } = renderSelector('en-US');

    fireEvent.keyDown(trigger, { key: 'Enter' });
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('menu')).toBeTruthy();

    fireEvent.keyDown(screen.getAllByRole('menuitem')[0], { key: 'Escape' });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    fireEvent.keyDown(trigger, { key: ' ' });
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
  });
});
