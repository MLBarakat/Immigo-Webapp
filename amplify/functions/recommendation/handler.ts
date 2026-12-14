// F-17 PLAN-REC-01 PR-F: raw API Gateway handler for POST /recommendations.
// Authentication is validated first; all learner reads and writes use the
// caller's Supabase JWT through RLS. The service role is never available here.

import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { createClient } from '@supabase/supabase-js';
import type { WebSocketLikeConstructor } from '@supabase/realtime-js';
import { computePlan } from '../shared/recommendation/index';
import { createEmptyLearnerSnapshot, buildLearnerSnapshot } from '../shared/recommendation/io/snapshotBuilder';
import {
  RecommendationRequestError,
  loadRecommendationHistory,
  persistPlanSnapshot,
  recordRecommendationEvent,
  type RecommendationEventInput,
} from '../shared/recommendation/io/persistence';
import { getEngineMode } from '../shared/recommendation/io/engineMode';
import { computeComeBack, computeSetPlan } from '../shared/recommendation/setSize';
import { buildSetPlanInput, setPlanView } from '../transcript/turn/set-size';
import type { RecommendationDb, RecommendationRow } from '../shared/recommendation/io/supabase';
import type { RecommendationEventName, TestVersion } from '../shared/recommendation/types';

const LambdaUnsupportedRealtimeTransport: WebSocketLikeConstructor = class {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;

  readonly CONNECTING = 0;
  readonly OPEN = 1;
  readonly CLOSING = 2;
  readonly CLOSED = 3;
  readonly readyState = 3;
  readonly url: string;
  readonly protocol = '';
  readonly bufferedAmount = 0;

  binaryType?: string;
  onopen: ((this: unknown, ev: Event) => unknown) | null = null;
  onmessage: ((this: unknown, ev: MessageEvent) => unknown) | null = null;
  onclose: ((this: unknown, ev: CloseEvent) => unknown) | null = null;
  onerror: ((this: unknown, ev: Event) => unknown) | null = null;

  constructor(address: string | URL, _subprotocols?: string | string[]) {
    this.url = address.toString();
  }

  close(): void {}

  send(_data: string | ArrayBufferLike | Blob | ArrayBufferView): void {
    throw new Error('Supabase Realtime is not available in the Lambda runtime.');
  }

  addEventListener(_type: string, _listener: EventListener): void {}

  removeEventListener(_type: string, _listener: EventListener): void {}
};

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';

const PLAN_TRIGGERS = [
  'onboarding', 'daily_first_open', 'session_end', 'mock_exam_complete', 'profile_change', 'backfill_replay',
] as const;
const EVENT_NAMES: readonly string[] = ['shown', 'accepted', 'dismissed', 'overridden', 'completed'];
const EVENT_SURFACES = [
  'onboarding', 'next_step_card', 'right_panel', 'exam_review', 'mode_gate', 'welcome_banner',
] as const;

function getHeader(headers: Record<string, string | undefined>, target: string): string | undefined {
  const key = target.toLowerCase();
  for (const name of Object.keys(headers)) {
    if (name.toLowerCase() === key) return headers[name];
  }
  return undefined;
}

function isRecord(value: unknown): value is RecommendationRow {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function invalid(message: string): RecommendationRequestError {
  return new RecommendationRequestError(message);
}

function createAuthClient() {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false },
    realtime: { transport: LambdaUnsupportedRealtimeTransport },
  });
}

function createUserScopedDb(token: string): RecommendationDb {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false },
    realtime: { transport: LambdaUnsupportedRealtimeTransport },
  }) as unknown as RecommendationDb;
}

function parseEventInput(body: RecommendationRow): RecommendationEventInput {
  const snapshotId = asString(body.snapshotId);
  const actionId = asString(body.actionId);
  const event = asString(body.event);
  const surface = asString(body.surface);
  if (!snapshotId || !actionId || !event || !surface) {
    throw invalid('snapshotId, actionId, event and surface are required.');
  }
  if (!EVENT_NAMES.includes(event)) throw invalid('Unsupported recommendation event.');
  if (!(EVENT_SURFACES as readonly string[]).includes(surface)) {
    throw invalid('Unsupported recommendation surface.');
  }
  return {
    snapshotId,
    actionId,
    event: event as RecommendationEventName,
    surface,
  };
}

export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  const traceId = getHeader(event.headers || {}, 'x-correlation-trace-id') || `reco-trace-${Date.now()}`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-API-Key,x-correlation-trace-id',
    'x-correlation-trace-id': traceId,
  };

  try {
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
      throw new Error('Supabase runtime configuration is missing.');
    }

    const authHeader = getHeader(event.headers || {}, 'authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return { statusCode: 401, headers, body: JSON.stringify({ error: 'Unauthorized: missing bearer token.' }) };
    }
    const token = authHeader.replace('Bearer ', '').trim();
    if (!token) {
      return { statusCode: 401, headers, body: JSON.stringify({ error: 'Unauthorized: missing bearer token.' }) };
    }
    const { data: userData, error: authError } = await createAuthClient().auth.getUser(token);
    if (authError || !userData?.user) {
      return { statusCode: 401, headers, body: JSON.stringify({ error: 'Unauthorized: invalid token.' }) };
    }
    const userId = userData.user.id;

    if (!event.body) throw invalid('A request body is required.');
    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(event.body);
    } catch {
      throw invalid('Malformed JSON body.');
    }
    if (!isRecord(parsedBody)) throw invalid('The request body must be an object.');

    const action = asString(parsedBody.action);
    if (!action) throw invalid('A supported action is required.');

    if (action === 'plan') {
      const trigger = asString(parsedBody.trigger) ?? undefined;
      if (trigger && !(PLAN_TRIGGERS as readonly string[]).includes(trigger)) {
        throw invalid('Unsupported recommendation trigger.');
      }
      if (parsedBody.persist !== undefined && typeof parsedBody.persist !== 'boolean') {
        throw invalid('persist must be a boolean.');
      }
      let testVersion: TestVersion | undefined;
      if (parsedBody.testVersion !== undefined) {
        if (parsedBody.testVersion !== '2008' && parsedBody.testVersion !== '2020') {
          throw invalid('Invalid test version.');
        }
        testVersion = parsedBody.testVersion;
      }

      const engineMode = getEngineMode();
      const now = new Date().toISOString();
      const snapshot = engineMode === 'off'
        ? createEmptyLearnerSnapshot(userId, now)
        : await buildLearnerSnapshot(createUserScopedDb(token), userId, now, {
          trigger,
          testVersionOverride: testVersion,
        });
      const plan = computePlan(snapshot);
      const snapshotId = engineMode === 'off' || parsedBody.persist === false
        ? null
        : await persistPlanSnapshot(
          createUserScopedDb(token),
          userId,
          plan,
          trigger,
          snapshot.accountTimezone,
        );
      // PR-C §5.8/§7: the plan response also carries the next set size and the
      // earliest come-back hour so no client re-derives either rule. A failure
      // omits the field instead of failing the whole response.
      let nextSet: ReturnType<typeof setPlanView> | null = null;
      let todayProgress: { answeredToday: number; budget: number } | null = null;
      let comeBack: ReturnType<typeof computeComeBack> | null = null;
      try {
        const primaryMode = plan.primary.params?.mode;
        if (primaryMode === 'practice' || primaryMode === 'study') {
          const setInput = buildSetPlanInput(snapshot, plan, primaryMode);
          const next = computeSetPlan(setInput);
          nextSet = setPlanView(next);
          todayProgress = {
            answeredToday: setInput.answeredToday,
            budget: next.budget ?? setInput.dailyTarget,
          };
        }
        comeBack = computeComeBack(
          Object.values(plan.items ?? {}).map(item => ({ dueAt: item.dueAt })),
          now,
          snapshot.accountTimezone,
        );
      } catch {
        // nextSet, todayProgress and comeBack remain null.
      }
      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({
          ...(nextSet ? { nextSet } : {}),
          ...(todayProgress ? { todayProgress } : {}),
          ...(comeBack ? { comeBack } : {}),
          plan,
          snapshotId,
          engineMode,
        }),
      };
    }

    const db = createUserScopedDb(token);
    if (action === 'event') {
      await recordRecommendationEvent(db, userId, parseEventInput(parsedBody));
      return { statusCode: 200, headers, body: JSON.stringify({ recorded: true }) };
    }

    if (action === 'history') {
      const rawLimit = parsedBody.limit;
      const limit = rawLimit === undefined ? 365 : rawLimit;
      if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1 || limit > 365) {
        throw invalid('History limit must be between 1 and 365.');
      }
      const rawVersion = parsedBody.testVersion;
      if (rawVersion !== undefined && rawVersion !== '2008' && rawVersion !== '2020') {
        throw invalid('History testVersion must be 2008 or 2020.');
      }
      return {
        statusCode: 200,
        headers,
        body: JSON.stringify(await loadRecommendationHistory(db, userId, limit, rawVersion)),
      };
    }

    throw invalid('Unsupported recommendation action.');
  } catch (error: unknown) {
    const isInvalid = error instanceof RecommendationRequestError
      || (typeof error === 'object' && error !== null && 'code' in error && error.code === 'INVALID_REQUEST');
    const code = isInvalid ? 'INVALID_REQUEST' : 'DOWNSTREAM_FAILURE';
    console.error(`[Recommendation] [${traceId}] ${code}`);
    return {
      statusCode: isInvalid ? 400 : 500,
      headers,
      body: JSON.stringify({
        error: isInvalid && error instanceof Error ? error.message : 'Recommendation service failure.',
        code,
      }),
    };
  }
};
