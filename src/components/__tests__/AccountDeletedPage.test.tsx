// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import '../../i18n';
import { AccountDeletedPage } from '../AccountDeletedPage';
import { dismissAccountDeleted, markAccountDeleted, useAccountDeleted } from '../../utils/accountDeleted';

afterEach(() => {
  cleanup();
  act(() => dismissAccountDeleted('login'));
});

describe('account deleted goodbye', () => {
  it('shows the goodbye and routes to sign-up or sign-in', () => {
    const { result } = renderHook(() => useAccountDeleted());
    act(() => markAccountDeleted());
    expect(result.current.deleted).toBe(true);

    render(<AccountDeletedPage />);
    expect(screen.getByText('Your account has been deleted')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Create a new account' }));
    expect(result.current).toEqual({ deleted: false, next: 'signup' });
  });

  it('returns to sign in', () => {
    const { result } = renderHook(() => useAccountDeleted());
    act(() => markAccountDeleted());
    render(<AccountDeletedPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Return to sign in' }));
    expect(result.current).toEqual({ deleted: false, next: 'login' });
  });
});
