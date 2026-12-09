import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { UserSettingsService, type WorkspaceLayoutWriteResult } from '../services/userSettingsService';
import type { WorkspaceLayout, WorkspaceLayoutDevice } from '../types/settings';
import {
  getDefaultValue,
  LAYOUT_VERSION,
  normalizeLayoutPatch,
  parseWorkspaceLayout,
  type DeviceClass,
  type HeightBucket,
} from '../utils/layout';

/** Versioned, per-user cache key for first paint. */
const LAYOUT_CACHE_KEY = (userId: string) => `immigo.layout.v1:${userId}`;

/** Coalescing window for layout writes (ms). */
export const WRITE_COALESCE_MS = 400;

const DEVICE_CLASSES: readonly DeviceClass[] = ['desktop', 'mobile'];

type DevicePatches = Record<DeviceClass, WorkspaceLayoutDevice>;

interface Store {
  userId: string | null;
  /** Saved values only (never defaults). */
  layout: WorkspaceLayout;
  /** Last revision known from the server; null until settings have loaded. */
  serverRev: number | null;
}

interface Pending {
  /** The account these patches belong to. */
  userId: string | null;
  patches: DevicePatches;
}

interface InFlight {
  token: object;
  deviceClass: DeviceClass;
  patch: WorkspaceLayoutDevice;
}

export interface UseWorkspaceLayoutOptions {
  userId: string | null;
  deviceClass: DeviceClass;
  /** Read once per mount by the caller; saved keys always win over these defaults. */
  heightBucket: HeightBucket;
  supabase: SupabaseClient | null;
  /** user_settings.workspace_layout as received through the existing settings channel. */
  remoteLayout?: unknown;
  /** user_settings.workspace_layout_rev; null/undefined until settings have loaded. */
  remoteRev?: number | null;
}

export interface UseWorkspaceLayoutReturn {
  /** Effective open state: saved value, else the §3.5 default for this device class and bucket. */
  isOpen: (key: string) => boolean;
  /** Toggle one key on the active device class. */
  toggle: (key: string) => void;
  /** Set one key explicitly on the active device class. */
  setOpen: (key: string, open: boolean) => void;
  /** Patch one or more keys on the active device class (optimistic, coalesced). */
  patch: (patch: Record<string, boolean>) => void;
  /** Open or close both desktop panels in one patch (Focus mode). */
  setPanelsOpen: (open: boolean) => void;
  /** A write failed and the local value is kept; call retry to send it again. */
  writeFailed: boolean;
  isWriting: boolean;
  retry: () => void;
}

function emptyLayout(): WorkspaceLayout {
  return { v: LAYOUT_VERSION, desktop: {}, mobile: {} };
}

function emptyPatches(): DevicePatches {
  return { desktop: {}, mobile: {} };
}

function readCache(userId: string | null): WorkspaceLayout {
  if (!userId) return emptyLayout();
  try {
    return parseWorkspaceLayout(localStorage.getItem(LAYOUT_CACHE_KEY(userId))) ?? emptyLayout();
  } catch {
    return emptyLayout();
  }
}

function withDevice(layout: WorkspaceLayout, deviceClass: DeviceClass, map: WorkspaceLayoutDevice): WorkspaceLayout {
  return deviceClass === 'desktop' ? { ...layout, desktop: map } : { ...layout, mobile: map };
}

/** Server value per key, except keys in `overlay` (local writes not yet acknowledged) keep the local value. */
function mergeRemote(local: WorkspaceLayout, remote: WorkspaceLayout, overlay: DevicePatches): WorkspaceLayout {
  return {
    v: LAYOUT_VERSION,
    desktop: { ...local.desktop, ...remote.desktop, ...overlay.desktop },
    mobile: { ...local.mobile, ...remote.mobile, ...overlay.mobile },
  };
}

/** Pending plus in-flight patches: everything a remote merge must not overwrite. */
function overlayOf(pending: Pending, inFlight: InFlight | null): DevicePatches {
  const overlay: DevicePatches = { desktop: { ...pending.patches.desktop }, mobile: { ...pending.patches.mobile } };
  if (inFlight) {
    overlay[inFlight.deviceClass] = { ...inFlight.patch, ...overlay[inFlight.deviceClass] };
  }
  return overlay;
}

function hasPending(pending: Pending): boolean {
  return DEVICE_CLASSES.some((dc) => Object.keys(pending.patches[dc]).length > 0);
}

/**
 * §3.4 layout preference hook.
 *
 * - Reads the per-user cache synchronously for first paint; defaults are merged per key at read time and never stored.
 * - Reads and writes only `layout[deviceClass]`.
 * - Writes are optimistic, coalesced for 400 ms, and sent one at a time, in order.
 * - A change of account discards pending writes; a previous account's data is never shown.
 * - Remote values merge per key; a key with a local write pending keeps the local value.
 */
export function useWorkspaceLayout({
  userId,
  deviceClass,
  heightBucket,
  supabase,
  remoteLayout,
  remoteRev,
}: UseWorkspaceLayoutOptions): UseWorkspaceLayoutReturn {
  const cachedForUser = useMemo(() => readCache(userId), [userId]);
  const [store, setStore] = useState<Store>(() => ({ userId, layout: cachedForUser, serverRev: null }));
  // A render for a user other than the stored one sees that user's cache, never the previous user's layout.
  const current: Store = store.userId === userId ? store : { userId, layout: cachedForUser, serverRev: null };

  // The failure flag belongs to the account that caused it, so it never shows for another account.
  const [failure, setFailure] = useState<{ userId: string | null; failed: boolean }>({ userId, failed: false });
  const writeFailed = failure.userId === userId && failure.failed;
  const [isWriting, setIsWriting] = useState(false);

  const pendingRef = useRef<Pending>({ userId, patches: emptyPatches() });
  const inFlightRef = useRef<InFlight | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const serverRevRef = useRef<number | null>(null);
  const flushRef = useRef<() => Promise<void>>(() => Promise.resolve());

  const scheduleFlush = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      void flushRef.current();
    }, WRITE_COALESCE_MS);
  }, []);

  /** Sends one device class's pending patch. Refs and setState only, so it is stable for this user and client. */
  const flush = useCallback(async (): Promise<void> => {
    const uid = pendingRef.current.userId;
    if (!uid || !supabase || inFlightRef.current) return;

    const dc = DEVICE_CLASSES.find((d) => Object.keys(pendingRef.current.patches[d]).length > 0);
    if (!dc) return;

    const patch = pendingRef.current.patches[dc];
    pendingRef.current = { userId: uid, patches: { ...pendingRef.current.patches, [dc]: {} } };
    const token = {};
    inFlightRef.current = { token, deviceClass: dc, patch };
    setIsWriting(true);
    setFailure({ userId: uid, failed: false });

    let result: WorkspaceLayoutWriteResult;
    try {
      result = await UserSettingsService.patchWorkspaceLayout(supabase, uid, dc, patch, serverRevRef.current ?? 0);
    } catch {
      result = { kind: 'failed' };
    }

    if (inFlightRef.current?.token === token) inFlightRef.current = null;
    if (pendingRef.current.userId !== uid) return; // account changed while the request was in flight: drop the result
    setIsWriting(false);

    if (result.kind === 'ok') {
      const serverLayout = result.layout;
      const rev = result.rev;
      serverRevRef.current = rev;
      const overlay = overlayOf(pendingRef.current, inFlightRef.current);
      setStore((prev) => {
        const base = prev.userId === uid ? prev : { userId: uid, layout: readCache(uid), serverRev: null };
        return { userId: uid, layout: mergeRemote(base.layout, serverLayout, overlay), serverRev: rev };
      });
      setFailure({ userId: uid, failed: false });
      if (hasPending(pendingRef.current)) scheduleFlush();
      return;
    }
    if (result.kind === 'noop') return;
    if (result.kind === 'missing') {
      // No settings row yet: keep the patch; the remote effect sends it once settings load.
      pendingRef.current = {
        userId: uid,
        patches: { ...pendingRef.current.patches, [dc]: { ...patch, ...pendingRef.current.patches[dc] } },
      };
      return;
    }
    if (result.kind === 'too_large') {
      // Cannot ever be sent: drop it, keep the local value, do not retry forever.
      setFailure({ userId: uid, failed: true });
      return;
    }
    // failed: keep the local value and the patch; retry is user-initiated (retry) or on the next online event.
    pendingRef.current = {
      userId: uid,
      patches: { ...pendingRef.current.patches, [dc]: { ...patch, ...pendingRef.current.patches[dc] } },
    };
    setFailure({ userId: uid, failed: true });
  }, [scheduleFlush, supabase]);

  useLayoutEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  // Account change: discard pending writes and timers from the previous account; forget the server revision.
  // The store needs no update here: `current` already ignores a store that belongs to another user.
  useEffect(() => {
    if (pendingRef.current.userId === userId) return;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    pendingRef.current = { userId, patches: emptyPatches() };
    serverRevRef.current = null;
  }, [userId]);

  // Remote values (settings load or realtime) merge per key; keys with local writes keep the local value.
  useEffect(() => {
    if (!userId || remoteRev === null || remoteRev === undefined) return;
    if (serverRevRef.current === remoteRev) return;

    serverRevRef.current = remoteRev;
    const remote = parseWorkspaceLayout(remoteLayout);
    const overlay = overlayOf(pendingRef.current, inFlightRef.current);
    setStore((prev) => {
      const base = prev.userId === userId ? prev : { userId, layout: readCache(userId), serverRev: null };
      return {
        userId,
        layout: remote ? mergeRemote(base.layout, remote, overlay) : base.layout,
        serverRev: remoteRev,
      };
    });
    // Settings have just loaded or changed: send anything that was waiting for a row.
    if (hasPending(pendingRef.current)) scheduleFlush();
  }, [userId, remoteRev, remoteLayout, scheduleFlush]);

  // Write the cache for the current user only, and only from a settled store.
  useEffect(() => {
    if (!userId || store.userId !== userId) return;
    try {
      localStorage.setItem(LAYOUT_CACHE_KEY(userId), JSON.stringify(store.layout));
    } catch {
      // Quota or unavailable storage: the layout stays in memory only.
    }
  }, [store, userId]);

  // Unmount flush: runs only on true unmount, once.
  useEffect(() => {
    const timer = timerRef;
    const flushNow = flushRef;
    return () => {
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
      void flushNow.current();
    };
  }, []);

  // Retry queued writes when the browser comes back online.
  useEffect(() => {
    const onOnline = () => {
      if (hasPending(pendingRef.current)) void flushRef.current();
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, []);

  const isOpen = useCallback(
    (key: string): boolean => {
      const saved = current.layout[deviceClass][key];
      if (typeof saved === 'boolean') return saved;
      return getDefaultValue(deviceClass, heightBucket, key) ?? false;
    },
    [current.layout, deviceClass, heightBucket],
  );

  const patch = useCallback(
    (input: Record<string, boolean>) => {
      const uid = userId;
      if (!uid) return;
      const clean = normalizeLayoutPatch(deviceClass, input);
      if (Object.keys(clean).length === 0) return;

      if (pendingRef.current.userId !== uid) {
        if (timerRef.current) {
          clearTimeout(timerRef.current);
          timerRef.current = null;
        }
        pendingRef.current = { userId: uid, patches: emptyPatches() };
        serverRevRef.current = null;
      }
      const queued = pendingRef.current.patches;
      pendingRef.current = {
        userId: uid,
        patches: { ...queued, [deviceClass]: { ...queued[deviceClass], ...clean } },
      };

      setStore((prev) => {
        const base = prev.userId === uid ? prev : { userId: uid, layout: readCache(uid), serverRev: null };
        return { ...base, layout: withDevice(base.layout, deviceClass, { ...base.layout[deviceClass], ...clean }) };
      });
      setFailure({ userId: uid, failed: false });
      scheduleFlush();
    },
    [scheduleFlush, userId, deviceClass],
  );

  const toggle = useCallback(
    (key: string) => {
      patch({ [key]: !isOpen(key) });
    },
    [isOpen, patch],
  );

  const setOpen = useCallback(
    (key: string, open: boolean) => {
      patch({ [key]: open });
    },
    [patch],
  );

  const setPanelsOpen = useCallback(
    (open: boolean) => {
      patch({ 'left.open': open, 'right.open': open });
    },
    [patch],
  );

  const retry = useCallback(() => {
    setFailure({ userId: pendingRef.current.userId, failed: false });
    void flushRef.current();
  }, []);

  return { isOpen, toggle, setOpen, patch, setPanelsOpen, writeFailed, isWriting, retry };
}
