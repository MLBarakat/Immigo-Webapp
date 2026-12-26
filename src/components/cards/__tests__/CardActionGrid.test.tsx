import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CardActionGrid } from '../CardActionGrid';

afterEach(cleanup);

describe('CardActionGrid', () => {
  it('uses one equal column per action in rows of up to three (no 3+1 wrap)', () => {
    const { rerender } = render(
      <CardActionGrid actions={[
        { id: 'a', label: 'One', onClick: vi.fn() },
        { id: 'b', label: 'Two', onClick: vi.fn() },
        { id: 'c', label: 'Three', onClick: vi.fn() },
      ]} />,
    );
    expect(screen.getByTestId('card-action-grid').dataset.columns).toBe('3');
    expect(screen.getByTestId('card-action-grid').style.getPropertyValue('--card-action-count')).toBe('3');

    rerender(
      <CardActionGrid actions={[1, 2, 3, 4, 5].map(index => ({
        id: String(index),
        label: `Action ${index}`,
        onClick: vi.fn(),
      }))} />,
    );
    const rows = screen.getAllByTestId('card-action-grid');
    expect(rows).toHaveLength(2);
    expect(rows[0].dataset.columns).toBe('3');
    expect(rows[1].dataset.columns).toBe('2');
    expect(rows.every(row => row.querySelectorAll('button').length <= 3)).toBe(true);
  });

  it('forces a single full-width column in compact layouts', () => {
    render(
      <CardActionGrid
        singleColumn
        actions={[
          { id: 'a', label: 'One', onClick: vi.fn() },
          { id: 'b', label: 'Two', onClick: vi.fn() },
        ]}
      />,
    );
    expect(screen.getByTestId('card-action-grid').dataset.columns).toBe('1');
  });

  it('disables every button while one action is busy and never fires it', () => {
    const onConfirm = vi.fn();
    render(
      <CardActionGrid actions={[
        { id: 'confirm', label: 'Exit', onClick: onConfirm, busy: true },
        { id: 'cancel', label: 'Keep going', onClick: vi.fn(), disabled: true },
      ]} />,
    );
    const exit = screen.getByRole('button', { name: 'Exit' });
    fireEvent.click(exit);
    expect(onConfirm).not.toHaveBeenCalled();
    expect((exit as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Keep going' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
