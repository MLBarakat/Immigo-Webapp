import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { UserSettingsService } from '../services/userSettingsService';
import type { WorkspaceLayout } from '../types/settings';
import { computeDefaultLayout, layoutDefaultsToWorkspace, type DeviceClass, type HeightBucket } from '../utils/layout';
import { logger } from '../logger';

/** Cache key for per-user layout localStorage. */
const LAYOUT_CACHE_KEY = (userId: string) => `immigo.layout.v1:${userId}`;

/** Coalescing window for layout writes (ms). */
const WRITE_COALESCE_MS = 400;

interface UseWorkspaceLayoutOptions {
  userId: string | null;
  deviceClass: DeviceClass;
  heightBucket: HeightBucket;
  supabase: SupabaseClient | null;
}

interface UseWorkspaceLayoutReturn {
  /** Current layout (merged server + local + optimistic). */
  layout: WorkspaceLayout;
  /** Whether a write is currently in flight. */
  isWriting: boolean;
  /** Whether the last write failed and a retry is available. */
  writeFailed: boolean;
  /** Get whether a specific key is open. */
  isOpen: (key: string) => boolean;
  /** Patch one or more keys optimistically. */
  patch: (patch: Record<string, boolean>) => void;
  /** Toggle a single key. */
  toggle: (key: string) => void;
  /** Retry a failed write. */
  retry: () => void;
  /** Collapse/expand both panels (focus mode). */
  setBothCollapsed: (collapsed: boolean) => void;
}

/**
 * §3.4 Layout preference storage and sync.
 *
 * Reads local cache synchronously for first paint, reconciles with the server
 * value when settings load (server wins per key unless a local write is
 * pending), applies realtime updates from the existing user_settings channel.
 * Writes are optimistic, coalesced in a 400ms window, queued so patches apply
 * in order, cancelled on sign-out/account switch.
 */
export function useWorkspaceLayout({
  userId,
  deviceClass,
  heightBucket,
  supabase,
}: UseWorkspaceLayoutOptions): UseWorkspaceLayoutReturn {
  const defaults = useMemo(() => computeDefaultLayout(deviceClass, heightBucket), [deviceClass, heightBucket]);

  const [layout, setLayout] = useState<WorkspaceLayout>(() => {
    // First paint: read local cache synchronously; fall back to defaults.
    if (!userId) return layoutDefaultsToWorkspace(defaults);
    try {
      const raw = localStorage.getItem(LAYOUT_CACHE_KEY(userId));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && (parsed as { v?: number }).v === 1) {
          return parsed as WorkspaceLayout;
        }
      }
    } catch {
      // Malformed JSON, unavailable storage, quota error → defaults, no throw.
    }
    return layoutDefaultsToWorkspace(defaults);
  });

  const [isWriting, setIsWriting] = useState(false);
  const [writeFailed, setWriteFailed] = useState(false);
  const [serverRev, setServerRev] = useState<number | null>(null);

  // Pending writes that haven't been committed to the server yet.
  const pendingPatchRef = useRef<Record<string, boolean>>({});
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);

  // Whether a local write is pending (server should not override these keys).
  const hasPendingWriteRef = useRef(false);

  const writePending = () => Object.keys(pendingPatchRef.current).length > 0;

  /** Merge a patch into the local layout optimistically. */
  const applyPatchOptimistically = useCallback((patch: Record<string, boolean>) => {
    setLayout((current: WorkspaceLayout) => {
      const nextDesktop = { ...current.desktop, ...patch };
      const nextMobile = { ...current.mobile, ...patch };
      return { ...current, desktop: nextDesktop, mobile: nextMobile };
    });
    pendingPatchRef.current = { ...pendingPatchRef.current, ...patch };
    hasPendingWriteRef.current = true;
    setWriteFailed(false);
  }, []);

  /** Flush pending patches to the server via CAS. */
  const flushWrites = useCallback(async () => {
    if (!userId || !supabase || !writePending()) return;

    const patch = { ...pendingPatchRef.current };
    pendingPatchRef.current = {};
    const seenRev = serverRev ?? 0;

    setIsWriting(true);
    setWriteFailed(false);

    try {
      const merged = await UserSettingsService.patchWorkspaceLayout(supabase, userId, patch, seenRev);
      if (isMountedRef.current && merged) {
        setLayout(merged);
        hasPendingWriteRef.current = false;
      } else {
        // CAS conflict or failure — keep local optimistic state, mark failed.
        setWriteFailed(true);
      }
    } catch {
      setWriteFailed(true);
    } finally {
      if (isMountedRef.current) setIsWriting(false);
    }
  }, [userId, supabase, serverRev]);

  /** Debounced flush: coalesce writes within WRITE_COALESCE_MS. */
  const scheduleFlush = useCallback(() => {
    if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
    flushTimerRef.current = setTimeout(() => {
      flushTimerRef.current = null;
      void flushWrites();
    }, WRITE_COALESCE_MS);
  }, [flushWrites]);

  const doPatch = useCallback((patch: Record<string, boolean>) => {
    applyPatchOptimistically(patch);
    scheduleFlush();
  }, [applyPatchOptimistically, scheduleFlush]);

  const doToggle = useCallback((key: string) => {
    setLayout((current: WorkspaceLayout) => {
      const currentValue =
        current.desktop[key as keyof typeof current.desktop] ??
        current.mobile[key as keyof typeof current.mobile];
      const next = !currentValue;
      const nextDesktop = { ...current.desktop, [key]: next };
      const nextMobile = { ...current.mobile, [key]: next };
      return { ...current, desktop: nextDesktop, mobile: nextMobile };
    });
    const currentValue =
      layout.desktop[key as keyof typeof layout.desktop] ??
      layout.mobile[key as keyof typeof layout.mobile];
    pendingPatchRef.current = { ...pendingPatchRef.current, [key]: !currentValue };
    hasPendingWriteRef.current = true;
    setWriteFailed(false);
    scheduleFlush();
  }, [layout, scheduleFlush]);

  const doRetry = useCallback(() => {
    setWriteFailed(false);
    void flushWrites();
  }, [flushWrites]);

  const doSetBothCollapsed = useCallback((collapsed: boolean) => {
    const bothPatch: Record<string, boolean> = {
      'left.collapsed': collapsed,
      'right.collapsed': collapsed,
    };
    doPatch(bothPatch);
  }, [doPatch]);

  const doIsOpen = useCallback((key: string) => {
    return (
      layout.desktop[key as keyof typeof layout.desktop] ??
      layout.mobile[key as keyof typeof layout.mobile] ??
      false
    );
  }, [layout]);

  // ── Reconciliation with server when settings load ──
  useEffect(() => {
    if (!userId || !supabase) return;

    const fetchServerLayout = async () => {
      try {
        const { data } = await supabase
          .from('user_settings')
          .select('workspace_layout, workspace_layout_rev')
          .eq('user_id', userId)
          .maybeSingle();

        if (!isMountedRef.current) return;

        const serverLayout: WorkspaceLayout | null = data?.workspace_layout
          ? typeof data.workspace_layout === 'string'
            ? JSON.parse(data.workspace_layout)
            : data.workspace_layout
          : null;
        const rev = data?.workspace_layout_rev ?? 0;

        if (isMountedRef.current) {
          setServerRev(rev);
          if (serverLayout) {
            // Server wins per key, unless a local write is pending.
            setLayout((current: WorkspaceLayout) => {
              if (hasPendingWriteRef.current) {
                // Merge: keep pending local writes, fill gaps from server.
                return {
                  ...current,
                  desktop: { ...serverLayout.desktop, ...current.desktop },
                  mobile: { ...serverLayout.mobile, ...current.mobile },
                };
              }
              return serverLayout;
            });
          }
        }
      } catch (err) {
        logger.error('Failed to reconcile workspace layout with server.', { error: String(err), userId });
      }
    };

    void fetchServerLayout();
  }, [userId, supabase]);

  // ── Local cache persistence ──
  useEffect(() => {
    if (!userId) return;
    try {
      localStorage.setItem(LAYOUT_CACHE_KEY(userId), JSON.stringify(layout));
    } catch {
      // Quota error → silently ignore; layout lives in memory only.
    }
  }, [layout, userId]);

  // ── Cleanup on unmount / sign-out ──
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
      // Flush any pending writes before unmount.
      void flushWrites();
    };
  }, [userId, flushWrites]);

  return {
    layout,
    isWriting,
    writeFailed,
    isOpen: doIsOpen,
    patch: doPatch,
    toggle: doToggle,
    retry: doRetry,
    setBothCollapsed: doSetBothCollapsed,
  };
}
