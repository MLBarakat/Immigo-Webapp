import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ActivityExitButton } from '../ActivityExitButton';

afterEach(cleanup);

describe('ActivityExitButton (session ring)', () => {
  it('uses the unchanged exit names for each mode', () => {
    const { rerender } = render(<ActivityExitButton mode="standard" onExit={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Exit Interview' })).toBeDefined();

    rerender(<ActivityExitButton mode="practice" onExit={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Exit Practice' })).toBeDefined();

    rerender(<ActivityExitButton mode="study" onExit={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Exit Study' })).toBeDefined();
  });

  it('shows no ring value and no description when the server sends no progress', () => {
    render(<ActivityExitButton mode="standard" onExit={vi.fn()} />);
    const button = screen.getByTestId('activity-exit-button');
    expect(button.getAttribute('data-progress')).toBe('0');
    expect(button.getAttribute('aria-describedby')).toBeNull();
    expect(screen.getByTestId('activity-exit-ring').getAttribute('style')).toContain('rgb(var(--status-review-300) / 0.28)');
  });

  it('exposes interview asked/total and clamps the ring to 0-100', () => {
    render(
      <ActivityExitButton
        mode="standard"
        progress={{ done: 4, total: 10 }}
        onExit={vi.fn()}
      />,
    );
    const button = screen.getByTestId('activity-exit-button');
    expect(button.getAttribute('data-progress')).toBe('40');
    const description = document.getElementById(button.getAttribute('aria-describedby') ?? '');
    expect(description?.textContent).toBe('4 of 10 questions asked');

    // A server value outside 0-100 never draws outside the ring.
    cleanup();
    render(
      <ActivityExitButton
        mode="study"
        progress={{ done: 12, total: 10 }}
        onExit={vi.fn()}
      />,
    );
    expect(screen.getByTestId('activity-exit-button').getAttribute('data-progress')).toBe('100');
  });

  it('shows answered/setSize for a set', () => {
    render(
      <ActivityExitButton
        mode="practice"
        progress={{ done: 3, total: 8 }}
        onExit={vi.fn()}
      />,
    );
    const button = screen.getByTestId('activity-exit-button');
    const description = document.getElementById(button.getAttribute('aria-describedby') ?? '');
    expect(description?.textContent).toBe('3 of 8 questions answered');
  });

  it('is disabled with aria-busy and ignores a second press while ending', () => {
    const onExit = vi.fn();
    render(<ActivityExitButton mode="standard" disabled onExit={onExit} />);
    const button = screen.getByTestId('activity-exit-button') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-busy')).toBe('true');
    fireEvent.click(button);
    expect(onExit).not.toHaveBeenCalled();
  });

  it('keeps reduced-motion classes alongside the pulse and anchors the RTL pill', () => {
    render(<ActivityExitButton mode="standard" progress={{ done: 1, total: 2 }} onExit={vi.fn()} />);
    const core = Array.from(screen.getByTestId('activity-exit-button').querySelectorAll('span'))
      .find(element => element.className.includes('animate-exit-ring'));
    expect(core?.className).toContain('motion-reduce:after:hidden');
    const pill = screen.getByTestId('activity-exit-wrapper').querySelector('.start-0');
    expect(pill?.className).toContain('start-0');
  });
});
