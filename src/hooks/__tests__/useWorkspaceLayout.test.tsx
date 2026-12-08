import { act, renderHook } from '@testing-library/react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useWorkspaceLayout } from '../useWorkspaceLayout';
import { UserSettingsService } from '../../services/userSettingsService';

vi.mock('../../services/userSettingsService', () => ({
  UserSettingsService: {
    patchWorkspaceLayout: vi.fn(),
  },
}));

const patchMock = vi.mocked(UserSettingsService.patchWorkspaceLayout);
const fakeSupabase = {} as SupabaseClient;

type Props = {
  userId: string | null;
  deviceClass: 'desktop' | 'mobile';
  heightBucket: 'tall' | 'short' | 'veryShort';
  supabase: SupabaseClient | null;
  remoteLayout?: unknown;
  remoteRev?: number | null;
};

const baseProps = (over: Partial<Props> = {}): Props => ({
  userId: 'user-1',
  deviceClass: 'desktop',
  heightBucket: 'tall',
  supabase: fakeSupabase,
  remoteLayout: null,
  remoteRev: 0,
  ...over,
});

const cacheKey = (userId: string) => `immigo.layout.v1:${userId}`;
const readCache = (userId: string) => JSON.parse(localStorage.getItem(cacheKey(userId)) ?? 'null');

beforeEach(() => {
  localStorage.clear();
  patchMock.mockReset();
  // The real service returns the merged layout; echo the written patch into the active device class.
  patchMock.mockImplementation(async (_sb, _uid, dc, patch) => ({
    kind: 'ok' as const,
    rev: 1,
    layout: {
      v: 1,
      desktop: dc === 'desktop' ? (patch as Record<string, boolean>) : {},
      mobile: dc === 'mobile' ? (patch as Record<string, boolean>) : {},
    },
  }));
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useWorkspaceLayout (T-1.2 reads, defaults, saved keys)', () => {
  it('saved values win over the defaults; missing keys fall back per key', () => {
    localStorage.setItem(
      cacheKey('user-1'),
      JSON.stringify({ v: 1, desktop: { 'left.performance': false }, mobile: {} }),
    );
    const { result } = renderHook(() => useWorkspaceLayout(baseProps()));

    expect(result.current.isOpen('left.performance')).toBe(false); // saved
    expect(result.current.isOpen('left.knowledgeBank')).toBe(true); // default, tall desktop
    expect(result.current.isOpen('left.studyBank')).toBe(false); // default, closed
  });

  it('a brand-new layout opens both desktop panels (regression D-2)', () => {
    const { result } = renderHook(() => useWorkspaceLayout(baseProps()));
    expect(result.current.isOpen('left.open')).toBe(true);
    expect(result.current.isOpen('right.open')).toBe(true);
  });

  it('defaults are merged at read time and never written to storage', () => {
    const { result } = renderHook(() => useWorkspaceLayout(baseProps()));
    act(() => result.current.toggle('left.studyBank'));
    act(() => vi.advanceTimersByTime(400));

    const cached = readCache('user-1');
    expect(Object.keys(cached.desktop)).toEqual(['left.studyBank']);
    expect(cached.mobile).toEqual({});
  });

  it('ignores legacy collapsed keys and non-boolean values from storage', () => {
    localStorage.setItem(
      cacheKey('user-1'),
      JSON.stringify({ v: 1, desktop: { 'left.collapsed': true, 'left.performance': 'no' }, mobile: {} }),
    );
    const { result } = renderHook(() => useWorkspaceLayout(baseProps()));
    expect(result.current.isOpen('left.open')).toBe(true);
    expect(result.current.isOpen('left.performance')).toBe(true); // default, the bad value was dropped
  });

  it('corrupt cache falls back to defaults without throwing', () => {
    localStorage.setItem(cacheKey('user-1'), '{broken');
    const { result } = renderHook(() => useWorkspaceLayout(baseProps()));
    expect(result.current.isOpen('left.open')).toBe(true);
  });
});

describe('useWorkspaceLayout (T-1.5 write path)', () => {
  it('coalesces patches inside the 400 ms window into one service call', async () => {
    const { result } = renderHook(() => useWorkspaceLayout(baseProps()));
    act(() => result.current.patch({ 'left.studyBank': true }));
    act(() => vi.advanceTimersByTime(200));
    act(() => result.current.patch({ 'left.performance': false }));
    await act(async () => { vi.advanceTimersByTime(400); });

    expect(patchMock).toHaveBeenCalledTimes(1);
    expect(patchMock.mock.calls[0][2]).toBe('desktop');
    expect(patchMock.mock.calls[0][3]).toEqual({ 'left.studyBank': true, 'left.performance': false });
  });

  it('applies later patches to the same key in order (last value wins)', async () => {
    const { result } = renderHook(() => useWorkspaceLayout(baseProps()));
    act(() => result.current.patch({ 'left.studyBank': true }));
    act(() => result.current.patch({ 'left.studyBank': false }));
    await act(async () => { vi.advanceTimersByTime(400); });

    expect(patchMock.mock.calls[0][3]).toEqual({ 'left.studyBank': false });
    expect(result.current.isOpen('left.studyBank')).toBe(false);
  });

  it('writes only into the active device class', async () => {
    const { result, rerender } = renderHook((p: Props) => useWorkspaceLayout(p), { initialProps: baseProps() });
    act(() => result.current.toggle('left.studyBank'));
    await act(async () => { vi.advanceTimersByTime(400); });

    rerender(baseProps({ deviceClass: 'mobile' }));
    act(() => result.current.toggle('left.studyBank'));
    await act(async () => { vi.advanceTimersByTime(400); });

    expect(patchMock.mock.calls.map((c) => c[2])).toEqual(['desktop', 'mobile']);
    const cached = readCache('user-1');
    expect(cached.desktop['left.studyBank']).toBe(true);
    expect(cached.mobile['left.studyBank']).toBe(true);
  });

  it('mobile never stores the desktop-only open keys', () => {
    const { result } = renderHook(() => useWorkspaceLayout(baseProps({ deviceClass: 'mobile' })));
    act(() => result.current.patch({ 'left.open': false }));
    expect(patchMock).not.toHaveBeenCalled();
  });

  it('Focus writes both panel keys in one patch', async () => {
    const { result } = renderHook(() => useWorkspaceLayout(baseProps()));
    act(() => result.current.setPanelsOpen(false));
    await act(async () => { vi.advanceTimersByTime(400); });

    expect(patchMock).toHaveBeenCalledTimes(1);
    expect(patchMock.mock.calls[0][3]).toEqual({ 'left.open': false, 'right.open': false });
    expect(result.current.isOpen('left.open')).toBe(false);
    expect(result.current.isOpen('right.open')).toBe(false);
  });

  it('unmount flushes pending writes exactly once', async () => {
    const { result, unmount } = renderHook(() => useWorkspaceLayout(baseProps()));
    act(() => result.current.toggle('left.studyBank'));
    expect(patchMock).not.toHaveBeenCalled();

    unmount();
    expect(patchMock).toHaveBeenCalledTimes(1);

    await act(async () => { vi.advanceTimersByTime(1000); });
    expect(patchMock).toHaveBeenCalledTimes(1);
  });
});

describe('useWorkspaceLayout (account switch, T-1.5 / D-6)', () => {
  it('does not show the previous account layout for the new user', () => {
    localStorage.setItem(
      cacheKey('user-1'),
      JSON.stringify({ v: 1, desktop: { 'left.studyBank': true }, mobile: {} }),
    );
    const { result, rerender } = renderHook((p: Props) => useWorkspaceLayout(p), { initialProps: baseProps() });
    expect(result.current.isOpen('left.studyBank')).toBe(true);

    rerender(baseProps({ userId: 'user-2' }));
    expect(result.current.isOpen('left.studyBank')).toBe(false);
  });

  it('discards pending patches of the previous account instead of sending them to the new user', async () => {
    const { result, rerender } = renderHook((p: Props) => useWorkspaceLayout(p), { initialProps: baseProps() });
    act(() => result.current.toggle('left.studyBank'));

    rerender(baseProps({ userId: 'user-2' }));
    await act(async () => { vi.advanceTimersByTime(1000); });

    expect(patchMock).not.toHaveBeenCalled();
    // Nothing from user-1 was written into user-2's storage.
    expect(readCache('user-2')?.desktop ?? {}).toEqual({});
  });
});

describe('useWorkspaceLayout (failures, retry, deferral)', () => {
  it('a failed write keeps the local value, shows writeFailed, and retry sends the same patch again', async () => {
    patchMock
      .mockResolvedValueOnce({ kind: 'failed' })
      .mockResolvedValueOnce({ kind: 'ok', rev: 1, layout: { v: 1, desktop: { 'left.studyBank': true }, mobile: {} } });
    const { result } = renderHook(() => useWorkspaceLayout(baseProps()));

    act(() => result.current.toggle('left.studyBank'));
    await act(async () => { vi.advanceTimersByTime(400); });

    expect(result.current.writeFailed).toBe(true);
    expect(result.current.isOpen('left.studyBank')).toBe(true);

    await act(async () => { result.current.retry(); });
    await act(async () => { vi.advanceTimersByTime(0); });

    expect(patchMock).toHaveBeenCalledTimes(2);
    expect(patchMock.mock.calls[1][3]).toEqual({ 'left.studyBank': true });
    expect(result.current.writeFailed).toBe(false);
  });

  it('a payload rejected as too large is not retried forever and keeps the local value', async () => {
    patchMock.mockResolvedValueOnce({ kind: 'too_large' });
    const { result } = renderHook(() => useWorkspaceLayout(baseProps()));

    act(() => result.current.toggle('left.studyBank'));
    await act(async () => { vi.advanceTimersByTime(3000); });

    expect(patchMock).toHaveBeenCalledTimes(1);
    expect(result.current.writeFailed).toBe(true);
    expect(result.current.isOpen('left.studyBank')).toBe(true);
  });

  it('a missing settings row defers the write until the settings load again', async () => {
    patchMock
      .mockResolvedValueOnce({ kind: 'missing' })
      .mockResolvedValueOnce({ kind: 'ok', rev: 1, layout: { v: 1, desktop: { 'left.studyBank': true }, mobile: {} } });
    const { result, rerender } = renderHook((p: Props) => useWorkspaceLayout(p), {
      initialProps: baseProps({ remoteRev: null }),
    });

    act(() => result.current.toggle('left.studyBank'));
    await act(async () => { vi.advanceTimersByTime(400); });
    expect(patchMock).toHaveBeenCalledTimes(1);
    expect(result.current.writeFailed).toBe(false);

    rerender(baseProps({ remoteRev: 0 }));
    await act(async () => { vi.advanceTimersByTime(400); });
    expect(patchMock).toHaveBeenCalledTimes(2);
    expect(patchMock.mock.calls[1][3]).toEqual({ 'left.studyBank': true });
  });
});

describe('useWorkspaceLayout (realtime merge, T-1.4)', () => {
  it('a remote update wins per key, but a key with a local pending write keeps the local value', () => {
    const { result, rerender } = renderHook((p: Props) => useWorkspaceLayout(p), { initialProps: baseProps() });
    act(() => result.current.toggle('left.studyBank')); // pending, not yet flushed

    rerender(baseProps({
      remoteRev: 3,
      remoteLayout: { v: 1, desktop: { 'left.studyBank': false, 'left.performance': false }, mobile: {} },
    }));

    expect(result.current.isOpen('left.studyBank')).toBe(true); // local pending wins
    expect(result.current.isOpen('left.performance')).toBe(false); // remote wins
  });

  it('a corrupt remote layout is ignored and never throws', () => {
    const { result, rerender } = renderHook((p: Props) => useWorkspaceLayout(p), { initialProps: baseProps() });
    expect(() => rerender(baseProps({ remoteRev: 2, remoteLayout: '{garbage' }))).not.toThrow();
    expect(result.current.isOpen('left.open')).toBe(true);
  });
});
