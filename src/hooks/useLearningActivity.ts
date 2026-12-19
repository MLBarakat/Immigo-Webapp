import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChatPersistenceService } from '../services/chatPersistenceService';
import {
  LearningActivityService,
  isOnAccountDate,
  type LearningActivityMode,
  type LearningActivityOutcome,
  type LearningActivityRow,
  type StartLearningActivityInput,
} from '../services/learningActivityService';
import type { SimulationMode, TestVersion } from '../context/conversationContextTypes';

/**
 * PR-2 (§2.1, §2.2, S-2): the activity-lifecycle coordinator.
 *
 * Owns the state machine, the activity id, the start/end/interrupt calls, the
 * same-day banner and the ended/in-progress signals the cards read. It never
 * owns audio, transcripts or exams: `useConversation` only consumes the gate.
 */

export type ActivityState = 'idle' | 'starting' | 'active' | 'ending' | 'ended';

export interface ActivityGate {
  isActive: boolean;
  activityId: string | null;
}

export interface EndedActivitySignal {
  activity: LearningActivityRow;
  outcome: LearningActivityOutcome;
  answered: number;
}

export interface UseLearningActivityOptions {
  userId: string | null;
  accountTimezone: string;
  sessionId: string | null;
  testVersion: TestVersion;
  /** An unfinished interview exists; the Resume card outranks the banner. */
  hasUnfinishedInterview: boolean;
  /** Fired after the activity id is known, before an end write starts. */
  onActivityStarted?: (activity: LearningActivityRow) => void;
  /** Fired once for every end (online or after the queued write succeeds). */
  onActivityEnded?: (signal: EndedActivitySignal) => void;
}

interface QueuedEnd {
  activityId: string;
  outcome: LearningActivityOutcome;
}

const QUEUE_KEY_PREFIX = 'immigo_activity_end_queue:';

function readQueue(userId: string): QueuedEnd[] {
  try {
    const raw = localStorage.getItem(`${QUEUE_KEY_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((entry) => {
      if (typeof entry !== 'object' || entry === null) return [];
      const record = entry as Record<string, unknown>;
      if (typeof record.activityId !== 'string') return [];
      const outcome = record.outcome;
      if (outcome !== 'completed' && outcome !== 'exited' && outcome !== 'interrupted') return [];
      return [{ activityId: record.activityId, outcome }];
    });
  } catch {
    return [];
  }
}

function writeQueue(userId: string, queue: QueuedEnd[]): void {
  try {
    if (queue.length === 0) localStorage.removeItem(`${QUEUE_KEY_PREFIX}${userId}`);
    else localStorage.setItem(`${QUEUE_KEY_PREFIX}${userId}`, JSON.stringify(queue));
  } catch {
    // Storage can be unavailable (private mode); the end stays in memory.
  }
}

export function useLearningActivity(options: UseLearningActivityOptions) {
  const { userId, accountTimezone, sessionId, testVersion, hasUnfinishedInterview } = options;
  const accountDate = ChatPersistenceService.getSessionDate(accountTimezone || 'UTC');
  const [state, setState] = useState<ActivityState>('idle');
  const [activity, setActivity] = useState<LearningActivityRow | null>(null);
  const [bannerActivity, setBannerActivity] = useState<LearningActivityRow | null>(null);
  const [interruptedActivity, setInterruptedActivity] = useState<LearningActivityRow | null>(null);
  const [lastEnded, setLastEnded] = useState<EndedActivitySignal | null>(null);
  const [endError, setEndError] = useState(false);

  const stateRef = useRef<ActivityState>('idle');
  const activityRef = useRef<LearningActivityRow | null>(null);
  const hydratedForRef = useRef<string | null>(null);
  const endWriteInFlightRef = useRef(false);
  const lastTouchAtRef = useRef(0);
  const resetOwnerRef = useRef<string | null | undefined>(undefined);
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  // A-7/F-16: a direct A→B switch clears every id-bearing card the coordinator
  // owns before the new owner's rows are hydrated.
  useEffect(() => {
    const owner = userId ?? null;
    if (resetOwnerRef.current === owner) return;
    resetOwnerRef.current = owner;
    setBannerActivity(null);
    setInterruptedActivity(null);
    setLastEnded(null);
    setEndError(false);
  }, [userId]);

  const applyState = useCallback((next: ActivityState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const applyActivity = useCallback((next: LearningActivityRow | null) => {
    if (activityRef.current?.id !== next?.id) lastTouchAtRef.current = 0;
    activityRef.current = next;
    setActivity(next);
  }, []);

  const emitEnded = useCallback((row: LearningActivityRow, outcome: LearningActivityOutcome, answered: number) => {
    const signal: EndedActivitySignal = { activity: row, outcome, answered };
    setLastEnded(signal);
    optionsRef.current.onActivityEnded?.(signal);
  }, []);

  const flushQueuedEnds = useCallback(async (ownerId: string) => {
    const queue = readQueue(ownerId);
    if (queue.length === 0) return;
    const remaining: QueuedEnd[] = [];
    for (const entry of queue) {
      try {
        const row = await LearningActivityService.end(ownerId, entry.activityId, entry.outcome);
        if (row) emitEnded(row, entry.outcome, 0);
      } catch {
        remaining.push(entry);
      }
    }
    writeQueue(ownerId, remaining);
  }, [emitEnded]);

  // §2.5: hydrate the open activity. A same-day interview stays active (the
  // Resume card handles it); same-day Practice/Study gets the in-progress
  // banner; an earlier-day activity is closed as interrupted and its summary
  // is offered once.
  useEffect(() => {
    if (!userId) {
      hydratedForRef.current = null;
      // Deferred so the effect never calls setState synchronously.
      void Promise.resolve().then(() => {
        applyState('idle');
        applyActivity(null);
        setBannerActivity(null);
        setInterruptedActivity(null);
        setLastEnded(null);
      });
      return;
    }
    const hydrationKey = `${userId}:${accountDate}`;
    if (hydratedForRef.current === hydrationKey) return;
    hydratedForRef.current = hydrationKey;
    let active = true;
    void (async () => {
      await flushQueuedEnds(userId);
      let open: LearningActivityRow | null = null;
      try {
        open = await LearningActivityService.getOpen(userId);
      } catch {
        open = null;
      }
      if (!active) return;
      if (!open) {
        applyState('idle');
        applyActivity(null);
        setBannerActivity(null);
      } else if (isOnAccountDate(open.last_activity_at, accountDate, accountTimezone || 'UTC')) {
        applyActivity(open);
        if (open.mode === 'standard') {
          applyState('active');
          setBannerActivity(null);
        } else {
          applyState('idle');
          setBannerActivity(open);
        }
      } else {
        try {
          const closed = await LearningActivityService.end(userId, open.id, 'interrupted', {
            endedAt: open.last_activity_at,
          });
          applyActivity(null);
          applyState('idle');
          setBannerActivity(null);
          if (closed) {
            setInterruptedActivity(closed);
            if (closed.mode === 'standard') {
              // The exam row still drives the Resume card; only the activity
              // needs closing. Practice/Study get the one-time summary.
              emitEnded(closed, 'interrupted', 0);
            } else if (!closed.summary_shown_at) {
              emitEnded(closed, 'interrupted', 0);
            }
          }
        } catch {
          applyState('idle');
          applyActivity(null);
        }
      }

      // An interrupted Practice/Study summary from any earlier day that has not
      // been shown yet (another device closed it) is offered once.
      if (!hasUnfinishedInterview) {
        const recent = await LearningActivityService.getEndedBetween(userId, {
          from: new Date(Date.now() - 14 * 86400000).toISOString(),
          to: new Date(Date.now() + 86400000).toISOString(),
          limit: 10,
        });
        const unshown = recent.find(
          (row) => row.outcome === 'interrupted' && row.mode !== 'standard' && row.summary_shown_at === null,
        );
        if (unshown && active) setInterruptedActivity(unshown);
      }
    })();
    return () => {
      active = false;
      // StrictMode re-runs this effect after cleanup; let the second run
      // hydrate instead of skipping it as already done.
      if (hydratedForRef.current === hydrationKey) hydratedForRef.current = null;
    };
  }, [
    accountDate,
    accountTimezone,
    applyActivity,
    applyState,
    emitEnded,
    flushQueuedEnds,
    hasUnfinishedInterview,
    userId,
  ]);

  // Retry queued ends when the connection returns.
  useEffect(() => {
    if (!userId) return undefined;
    const retry = () => { void flushQueuedEnds(userId); };
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [flushQueuedEnds, userId]);

  const startActivity = useCallback(async (
    input: Omit<StartLearningActivityInput, 'testVersion' | 'sessionId'> & {
      mode: LearningActivityMode;
      testVersion?: TestVersion;
      sessionId?: string | null;
    },
  ): Promise<LearningActivityRow | null> => {
    if (!userId) return null;
    applyState('starting');
    setEndError(false);
    try {
      const row = await LearningActivityService.start(userId, {
        ...input,
        testVersion: input.testVersion ?? testVersion,
        sessionId: input.sessionId ?? sessionId,
        closeOpenAs: 'exited',
      });
      if (!row) {
        applyState('idle');
        return null;
      }
      applyActivity(row);
      applyState('active');
      setBannerActivity(null);
      optionsRef.current.onActivityStarted?.(row);
      return row;
    } catch {
      applyState('idle');
      return null;
    }
  }, [applyActivity, applyState, sessionId, testVersion, userId]);

  const endActivity = useCallback(async (outcome: LearningActivityOutcome): Promise<boolean> => {
    const current = activityRef.current;
    // A hydrated same-day Practice/Study activity sits on the in-progress
    // banner while the hook state is idle; End must close it without first
    // continuing it into the chat.
    const endingBanner = stateRef.current === 'idle' && bannerActivity?.id === current?.id;
    // A second click, a double submit, or an exit after completion must not
    // write a second end or overwrite the recorded outcome.
    if (
      !userId
      || !current
      || endWriteInFlightRef.current
      || (stateRef.current !== 'active' && !endingBanner)
    ) return false;
    endWriteInFlightRef.current = true;
    setEndError(false);
    applyState('ending');
    try {
      const row = await LearningActivityService.end(userId, current.id, outcome);
      applyActivity(row);
      applyState('ended');
      setBannerActivity(null);
      if (row) emitEnded(row, outcome, 0);
      return true;
    } catch (error) {
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      if (offline) {
        // §2.6: end locally and queue the write; the card and report follow
        // once the queued write succeeds.
        writeQueue(userId, [...readQueue(userId), { activityId: current.id, outcome }]);
        applyState('ended');
        setBannerActivity(null);
        return true;
      }
      void error;
      setEndError(true);
      applyState('active');
      return false;
    } finally {
      endWriteInFlightRef.current = false;
    }
  }, [applyActivity, applyState, bannerActivity, emitEnded, userId]);

  const continueActivity = useCallback(async (): Promise<boolean> => {
    const open = bannerActivity ?? activityRef.current;
    if (!userId || !open) return false;
    setBannerActivity(null);
    applyActivity(open);
    applyState('active');
    void LearningActivityService.touch(open.id);
    return true;
  }, [applyActivity, applyState, bannerActivity, userId]);

  const touchActivity = useCallback(() => {
    const current = activityRef.current;
    if (!current || stateRef.current !== 'active') return;
    // A-5: one touch per minute per activity; the server still stamps every
    // graded answer, so this throttle only bounds client chatter.
    const now = Date.now();
    if (now - lastTouchAtRef.current < 60_000) return;
    lastTouchAtRef.current = now;
    void LearningActivityService.touch(current.id);
  }, []);

  const markInterruptedSummaryShown = useCallback(() => {
    if (!interruptedActivity) return;
    void LearningActivityService.markSummaryShown(interruptedActivity.id);
    setInterruptedActivity(null);
  }, [interruptedActivity]);

  const dismissLastEnded = useCallback(() => setLastEnded(null), []);
  const clearEndError = useCallback(() => setEndError(false), []);

  const gate: ActivityGate = useMemo(() => ({
    isActive: state === 'active',
    activityId: state === 'active' ? activity?.id ?? null : null,
  }), [activity, state]);

  return {
    state,
    activity,
    gate,
    bannerActivity,
    interruptedActivity,
    lastEnded,
    endError,
    startActivity,
    endActivity,
    continueActivity,
    touchActivity,
    markInterruptedSummaryShown,
    dismissLastEnded,
    clearEndError,
    accountDate,
  };
}

export type LearningActivityCoordinator = ReturnType<typeof useLearningActivity>;
export type { LearningActivityMode, LearningActivityOutcome, LearningActivityRow };
export type { SimulationMode };
