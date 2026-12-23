import { apiBaseUrl } from '../config/amplifyOutputs';
import i18n from '../i18n';
import { logger } from '../logger';
import { markDocTombstone } from '../utils/docTombstone';
import type { SimulationMode, TestVersion } from '../context/conversationContextTypes';

const API_BASE_URL = apiBaseUrl || import.meta.env.VITE_API_BASE_URL || '';
// NOTE: no VITE_API_KEY here by design. A key baked into the web bundle is
// public to anyone who downloads the JS, so it cannot serve as a secret.
// The backend does not validate X-API-Key; requests authenticate with the
// short-lived Bearer session token instead.

export interface ApiRequestOptions extends Omit<RequestInit, 'headers'> {
  headers?: Record<string, string>;
}

interface ApiErrorPayload {
  error?: string;
  message?: string;
  [key: string]: unknown;
}

export type MockExamAction = 'new' | 'resume';

export interface ActivityProgressPayload {
  answered: number;
  setSize: number;
  complete: boolean;
  endReason?: 'set_complete' | 'fatigue_end';
  /** §5.7(c): a recovery question is served before the set ends. */
  serveRecovery?: boolean;
}

function parseActivityProgress(raw: unknown): ActivityProgressPayload | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const value = raw as Record<string, unknown>;
  if (typeof value.answered !== 'number' || typeof value.setSize !== 'number') return null;
  if (typeof value.complete !== 'boolean') return null;
  const endReason = value.endReason === 'set_complete' || value.endReason === 'fatigue_end'
    ? value.endReason
    : undefined;
  return {
    answered: value.answered,
    setSize: value.setSize,
    complete: value.complete,
    ...(endReason ? { endReason } : {}),
    ...(value.serveRecovery === true ? { serveRecovery: true } : {}),
  };
}

/** §5.12: the frozen set plan the summary renders. */
export interface ActivitySetPlanView {
  size: number;
  kind: 'core' | 'bonus';
  estMinutes: number;
  reasons: string[];
}

export type ActivityNextOptionKind =
  | 'next_set'
  | 'quick_quiz'
  | 'switch'
  | 'bonus'
  | 'mock'
  | 'english'
  | 'finish';

export interface ActivityNextOption {
  id: string;
  kind: ActivityNextOptionKind;
  size?: number;
  estMinutes?: number;
  label?: string;
  recommended: boolean;
}

export interface ActivityTodayProgress {
  answeredToday: number;
  budget: number;
}

export interface ActivityComeBack {
  at: string;
  count: number;
}

export interface ActivityTomorrow {
  due: number;
  newItems: number;
}

const NEXT_OPTION_KINDS: readonly ActivityNextOptionKind[] = [
  'next_set', 'quick_quiz', 'switch', 'bonus', 'mock', 'english', 'finish',
];

function parseSetPlanView(raw: unknown): ActivitySetPlanView | null {
  if (!isRecord(raw)) return null;
  if (!isFiniteNumber(raw.size) || (raw.kind !== 'core' && raw.kind !== 'bonus')) return null;
  if (!isFiniteNumber(raw.estMinutes) || !isStringArray(raw.reasons)) return null;
  return { size: raw.size, kind: raw.kind, estMinutes: raw.estMinutes, reasons: raw.reasons };
}

function parseNextOptions(raw: unknown): ActivityNextOption[] | null {
  if (!Array.isArray(raw)) return null;
  return raw.flatMap((entry): ActivityNextOption[] => {
    if (!isRecord(entry) || typeof entry.id !== 'string') return [];
    if (typeof entry.kind !== 'string'
      || !NEXT_OPTION_KINDS.includes(entry.kind as ActivityNextOptionKind)) return [];
    if (typeof entry.recommended !== 'boolean') return [];
    return [{
      id: entry.id,
      kind: entry.kind as ActivityNextOptionKind,
      recommended: entry.recommended,
      ...(isFiniteNumber(entry.size) ? { size: entry.size } : {}),
      ...(isFiniteNumber(entry.estMinutes) ? { estMinutes: entry.estMinutes } : {}),
      ...(typeof entry.label === 'string' ? { label: entry.label } : {}),
    }];
  });
}

function parseTodayProgress(raw: unknown): ActivityTodayProgress | null {
  if (!isRecord(raw) || !isFiniteNumber(raw.answeredToday) || !isFiniteNumber(raw.budget)) return null;
  return { answeredToday: raw.answeredToday, budget: raw.budget };
}

function parseComeBack(raw: unknown): ActivityComeBack | null {
  if (!isRecord(raw) || typeof raw.at !== 'string' || !isFiniteNumber(raw.count)) return null;
  return { at: raw.at, count: raw.count };
}

function parseTomorrow(raw: unknown): ActivityTomorrow | null {
  if (!isRecord(raw) || !isFiniteNumber(raw.due) || !isFiniteNumber(raw.newItems)) return null;
  return { due: raw.due, newItems: raw.newItems };
}

function parseRecommendationNextSet(raw: unknown): RecommendationNextSetView | null {
  if (!isRecord(raw)) return null;
  if (!isFiniteNumber(raw.size) || (raw.kind !== 'core' && raw.kind !== 'bonus')) return null;
  if (!isFiniteNumber(raw.estMinutes) || !isStringArray(raw.reasons)) return null;
  return { size: raw.size, kind: raw.kind, estMinutes: raw.estMinutes, reasons: raw.reasons };
}

export type MockExamReviewDecisionChoice =
  | 'practice'
  | 'study'
  | 'new_interview'
  | 'finish_for_now';

export interface MockExamReviewDecision {
  choice: MockExamReviewDecisionChoice;
  note: string | null;
  decidedAt: string;
}

export interface MockExamFeedback {
  summary: string;
  strengths: string[];
  suggestions: string[];
  recommendedMode: 'practice' | 'study';
  recommendationReason: string;
  /** Optional engine-owned choice; absent when the engine is off. */
  recommendedChoice?: MockExamReviewDecisionChoice;
}

export interface MockExamReviewScorecard {
  testVersion: TestVersion;
  civics: {
    correct: number;
    incorrect: number;
    total: number;
    /** Number of partly correct answers in this interview. */
    partial?: number;
    accuracyPercent: number;
    /** Correct answers required by this question bank's passing threshold. */
    passAt: number;
    /** Whether this attempt reached the passing threshold. */
    thresholdReached: boolean;
  };
  english: {
    included: boolean;
    /** 'passed' | 'not_passed' | 'skipped' | 'not_required' | null */
    readingOutcome?: 'passed' | 'not_passed' | 'skipped' | 'not_required' | null;
    /** 'passed' | 'not_passed' | 'skipped' | 'not_required' | null */
    writingOutcome?: 'passed' | 'not_passed' | 'skipped' | 'not_required' | null;
  };
  /** Last 5 completed simulations of this test version; current is marked. */
  history?: { completedAt: string; correct: number; asked: number; passed: boolean; isCurrent: boolean }[];
  durationMinutes?: number | null;
}

export interface MockExamQuestionOutcome {
  question: string;
  verdict: 'correct' | 'incorrect' | 'partial';
  acceptableAnswers: string[] | null;
  /** Focus category ID if this question maps to a focus area. */
  focusCategoryId?: string;
  /** The user's own answer texts for this question (for "You said"). */
  youSaid?: string[] | null;
}

export interface MockExamFocusSuggestion {
  id: string;
  label: string;
}

export interface MockExamFocusAreaMiss {
  categoryId: string;
  title: string;
  missed: number;
  partial: number;
  asked: number;
}

export interface MockExamReview {
  report: string;
  feedback: MockExamFeedback;
  scorecard: MockExamReviewScorecard;
  questionOutcomes: MockExamQuestionOutcome[];
  suggestedFocus: MockExamFocusSuggestion[];
  /** PR-3: focus areas with misses in this interview only; absent on old reports. */
  missedFocusAreas?: MockExamFocusAreaMiss[];
}

export type ExamIntroKind = 'first-time' | 'returning' | 'resume';

/** Deterministic Standard Interview opening copy; never spoken before Ready. */
export interface ExamIntro {
  kind: ExamIntroKind;
  icebreaker: string;
  facts: string;
  rules: string[];
  readyPrompt: string;
}

/** F-17: narrow, validated views of the server-owned recommendation contract. */
/** `off` is the server kill switch: no plan, no recommendation surfaces. */
export type RecommendationEngineMode = 'off' | 'on';

/** F-17 PR-14b: the server's focus selection, still unapplied until confirmation. */
export interface RecommendationFocusView {
  categoryIds: string[];
  all: boolean;
}

export interface RecommendationActionView {
  id: string;
  type: string;
  params: Record<string, unknown>;
  /** Optional server-owned display keys; the client only accepts its own namespace. */
  titleKey?: string;
  ctaKey?: string;
  reasons?: readonly { code: string; params: Record<string, unknown> }[];
}

export type RecommendationItemStatus =
  | 'unseen'
  | 'lapsed'
  | 'mastered'
  | 'solid'
  | 'shaky'
  | 'learning';

/** F-08 PR-2: the plan's reporting summary for the Progress block. */
export interface RecommendationReportingView {
  v: 1;
  review: {
    dueNow: number;
    reviewAgain: number;
    next7: { date: string; count: number }[];
  };
  firstTry30d: {
    eligible: number;
    clean: number;
    weekly: { weekStart: string; eligible: number; clean: number }[];
  };
  activity: { activeDaysLast14: number; daysSinceLastMock: number | null };
  simulations: {
    passMark: number;
    questionsAsked: number;
    recent: { completedAt: string; correct: number; incorrect: number; passed: boolean }[];
    mostMissed: { categoryId: string; title: string; misses: number; asked: number }[];
  } | null;
}

/** F-17 PR-Ib: only the server-owned right-panel facts the client renders. */
export type RecommendationPacingTimeframe =
  | 'within_1_month'
  | 'one_to_three_months'
  | 'over_3_months'
  | 'awaiting_notice';

/** Plan v4 §9.3: the server's weekly-goal explainer. Never recomputed here. */
export interface RecommendationPacingExplainView {
  unseen: number;
  weak: number;
  due: number;
  workload: number;
  timeframe: RecommendationPacingTimeframe | null;
  studyDays: number | null;
  dailyTarget: number | null;
  weeklyTarget: number;
  usedDefault: boolean;
}

const RECOMMENDATION_PACING_TIMEFRAMES: readonly RecommendationPacingTimeframe[] = [
  'within_1_month', 'one_to_three_months', 'over_3_months', 'awaiting_notice',
];

function isRecommendationPacingTimeframe(value: unknown): value is RecommendationPacingTimeframe {
  return typeof value === 'string'
    && (RECOMMENDATION_PACING_TIMEFRAMES as readonly string[]).includes(value);
}

function parsePacingExplain(raw: unknown): RecommendationPacingExplainView | null {
  if (!isRecord(raw)) return null;
  if (!isFiniteNumber(raw.unseen) || !isFiniteNumber(raw.weak) || !isFiniteNumber(raw.due)) return null;
  if (!isFiniteNumber(raw.workload) || !isFiniteNumber(raw.weeklyTarget)) return null;
  if (raw.timeframe !== null && !isRecommendationPacingTimeframe(raw.timeframe)) return null;
  if (raw.studyDays !== null && !isFiniteNumber(raw.studyDays)) return null;
  if (raw.dailyTarget !== null && !isFiniteNumber(raw.dailyTarget)) return null;
  if (typeof raw.usedDefault !== 'boolean') return null;
  return {
    unseen: raw.unseen,
    weak: raw.weak,
    due: raw.due,
    workload: raw.workload,
    timeframe: raw.timeframe,
    studyDays: raw.studyDays,
    dailyTarget: raw.dailyTarget,
    weeklyTarget: raw.weeklyTarget,
    usedDefault: raw.usedDefault,
  };
}

export interface RecommendationProgressView {
  coverage: {
    seen: number;
    mastered: number;
    poolSize: number;
  };
  categories: readonly {
    categoryId: string;
    title: string;
    poolSize: number;
    seen: number;
    coverage: number;
    statusCounts: Record<RecommendationItemStatus, number>;
    dueCount: number;
  }[];
  pacing: {
    proposedWeeklyTarget: number;
    explain?: RecommendationPacingExplainView;
  };
  items: Record<string, { status: RecommendationItemStatus; dueAt: string | null }>;
  reporting?: RecommendationReportingView;
}

export interface RecommendationPlanView {
  engineVersion: string;
  generatedAt: string;
  degraded: boolean;
  degradedReasons: string[];
  primary: RecommendationActionView;
  secondary: RecommendationActionView[];
  /** Normalized narrow view; the wire shape is unchanged. */
  progress?: RecommendationProgressView;
  /** F-17 PR-14b: rendered from the unchanged server plan; only a suggestion. */
  sessionPlan?: { focus: RecommendationFocusView };
  /** The full server plan already carries these facts at the top level. */
  coverage?: RecommendationProgressView['coverage'];
  categories?: RecommendationProgressView['categories'];
  pacing?: RecommendationProgressView['pacing'];
  items?: Record<string, { status: RecommendationItemStatus; dueAt: string | null; pKnow?: number }>;
}

export interface RecommendationNextSetView {
  size: number;
  kind: 'core' | 'bonus';
  estMinutes: number;
  reasons: string[];
}

export interface RecommendationPlanResponse {
  plan: RecommendationPlanView;
  snapshotId: string | null;
  engineMode: RecommendationEngineMode;
  /** Plan v4 §5.8/§7: server-owned next set, omitted when it does not apply. */
  nextSet?: RecommendationNextSetView | null;
  /** Plan v4 §9.3: today's answered count and daily budget. */
  todayProgress?: ActivityTodayProgress | null;
  /** The earliest hour with enough due items; never computed on the client. */
  comeBack?: ActivityComeBack | null;
}

export interface RecommendationHistoryPoint {
  createdAt: string;
  stage: string;
  coverage: number;
  masteredItems: number;
  poolSize: number;
  testVersion: string;
  trigger: string;
}

export interface RecommendationPlanRequest {
  trigger?: string;
  testVersion?: '2008' | '2020';
  persist?: boolean;
}

export interface RecommendationEventRequest {
  snapshotId: string;
  actionId: string;
  event: 'shown' | 'accepted' | 'dismissed' | 'overridden' | 'completed';
  surface: string;
}

/**
 * Reduces unknown server payloads to shape metadata for logs. Full bodies
 * can echo user transcripts or PII and must never reach the console.
 */
function summarizePayloadForLog(value: unknown): Record<string, unknown> {
  try {
    if (value && typeof value === 'object') {
      const keys = Object.keys(value as Record<string, unknown>);
      return { keys, size: JSON.stringify(value)?.length ?? 0 };
    }
    return { type: typeof value };
  } catch {
    return { type: typeof value };
  }
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly data: unknown;

  constructor(message: string, status: number, data: unknown) {
    super(message);
    this.status = status;
    this.data = data;
    this.name = 'ApiError';

    Object.setPrototypeOf(this, ApiError.prototype);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const extendedError = Error as any;
    if (typeof extendedError.captureStackTrace === 'function') {
      extendedError.captureStackTrace(this, ApiError);
    }
  }
}

export class ApiClient {
  private readonly token: string;
  // Track the configuration URL string inside the instance scope
  private readonly baseUrl: string;

  // FIXED: Constructor signature updated to accept an optional base URL parameter
  constructor(token: string, baseUrl?: string) {
    if (!token) {
      throw new Error('Security Exception: Cannot instantiate API client without a valid JSON Web Token authorization anchor.');
    }
    this.token = token;
    // Resolve dynamic parameter first, then look for static environment configurations
    this.baseUrl = baseUrl || API_BASE_URL || '';
  }

  private buildRequestUrl(url: string): string {
    const normalizedPath = url.replace(/^\//, '');

    if (!this.baseUrl) {
      return normalizedPath ? `/${normalizedPath}` : '/';
    }

    const normalizedBase = this.baseUrl.endsWith('/') ? this.baseUrl : `${this.baseUrl}/`;
    return new URL(normalizedPath, normalizedBase).toString();
  }

  private async fetchWithAuth(url: string, options: ApiRequestOptions = {}): Promise<Response> {
    const headersInstance = new Headers();

    headersInstance.set('Authorization', `Bearer ${this.token}`);
    headersInstance.set('Content-Type', 'application/json');

    if (options.headers) {
      const headerKeys = Object.keys(options.headers);
      for (let i = 0; i < headerKeys.length; i++) {
        const key = headerKeys[i];
        headersInstance.set(key, options.headers[key]);
      }
    }

    const fullUrl = this.buildRequestUrl(url);

    logger.debug(`API Request: ${options.method || 'GET'} ${fullUrl}`);

    const fetchInit: RequestInit = {
      method: options.method,
      body: options.body,
      mode: options.mode,
      credentials: options.credentials,
      cache: options.cache,
      redirect: options.redirect,
      referrer: options.referrer,
      integrity: options.integrity,
      signal: options.signal,
      headers: headersInstance
    };

    const response = await fetch(fullUrl, fetchInit);

    if (!response.ok) {
      let errorData: unknown;
      try {
        errorData = await response.json();
      } catch {
        errorData = { message: response.statusText };
      }

      const errorPayload = errorData as ApiErrorPayload;
      // A 401 means the session token is no longer valid; show a plain message
      // instead of the server's raw text (for example "Invalid JWT").
      const errorMessage = response.status === 401
        ? i18n.t('app.sessionExpired', { ns: 'common' })
        : errorPayload?.error || errorPayload?.message || i18n.t('app.networkError', { ns: 'common' });

      logger.error(`API Error Response: ${response.status} captured on request to ${fullUrl}`, {
        status: response.status,
        errorMessage: errorMessage.slice(0, 500),
        responseShape: summarizePayloadForLog(errorData),
      });

      throw new ApiError(errorMessage, response.status, errorData);
    }

    return response;
  }

  async deleteAccount(): Promise<void> {
    const response = await this.fetchWithAuth('/delete-account', { method: 'POST' });
    const data: unknown = await response.json();
    if (!isRecord(data) || data.deleted !== true) {
      throw new ApiError('Structural Exception: Invalid account deletion response.', 500, data);
    }
  }

  /** F-17: request a server-computed plan. The client never decides correctness. */
  async postRecommendationPlan(
    request: RecommendationPlanRequest = {},
    signal?: AbortSignal,
  ): Promise<RecommendationPlanResponse> {
    const response = await this.fetchWithAuth('/recommendations', {
      method: 'POST',
      body: JSON.stringify({ action: 'plan', ...request }),
      signal,
    });
    const data: unknown = await response.json();
    if (!this.isRecommendationPlanResponse(data)) {
      throw new ApiError('Structural Exception: Invalid recommendation plan response.', 500, data);
    }
    const progress = recommendationProgressFromPlan(data.plan);
    const focus = recommendationFocusFromPlan(data.plan);
    // Drop the raw field first: callers may read it directly, so an invalid
    // server value must never survive simply because the optional field parsed.
    const plan = { ...data.plan } as RecommendationPlanView & { sessionPlan?: unknown };
    delete plan.sessionPlan;
    const nextSet = parseRecommendationNextSet((data as { nextSet?: unknown }).nextSet);
    const todayProgress = parseTodayProgress((data as { todayProgress?: unknown }).todayProgress);
    const comeBack = parseComeBack((data as { comeBack?: unknown }).comeBack);
    return {
      ...data,
      ...(nextSet ? { nextSet } : {}),
      ...(todayProgress ? { todayProgress } : {}),
      ...(comeBack ? { comeBack } : {}),
      plan: {
        ...plan,
        ...(progress ? { progress } : {}),
        ...(focus ? { sessionPlan: { focus } } : {}),
      },
    };
  }

  /** F-17: record a server-validated recommendation event. */
  async postRecommendationEvent(
    request: RecommendationEventRequest,
    signal?: AbortSignal,
  ): Promise<{ recorded: true }> {
    const response = await this.fetchWithAuth('/recommendations', {
      method: 'POST',
      body: JSON.stringify({ action: 'event', ...request }),
      signal,
    });
    const data: unknown = await response.json();
    if (!isRecord(data) || data.recorded !== true) {
      throw new ApiError('Structural Exception: Invalid recommendation event response.', 500, data);
    }
    return { recorded: true };
  }

  /** F-17: read the bounded, server-owned progress history. */
  async postRecommendationHistory(
    limit = 365,
    signal?: AbortSignal,
  ): Promise<{ points: RecommendationHistoryPoint[] }> {
    const response = await this.fetchWithAuth('/recommendations', {
      method: 'POST',
      body: JSON.stringify({ action: 'history', limit }),
      signal,
    });
    const data: unknown = await response.json();
    if (!isRecord(data) || !Array.isArray(data.points) || !data.points.every(isRecommendationHistoryPoint)) {
      throw new ApiError('Structural Exception: Invalid recommendation history response.', 500, data);
    }
    return { points: data.points };
  }

  private isRecommendationPlanResponse(value: unknown): value is RecommendationPlanResponse {
    if (!isRecord(value)) return false;
    if (value.engineMode !== 'off' && value.engineMode !== 'on') return false;
    if (value.snapshotId !== null && typeof value.snapshotId !== 'string') return false;
    if (!isRecord(value.plan)) return false;
    const plan = value.plan;
    if (typeof plan.engineVersion !== 'string' || typeof plan.generatedAt !== 'string') return false;
    if (typeof plan.degraded !== 'boolean' || !Array.isArray(plan.degradedReasons)) return false;
    if (!isRecommendationActionView(plan.primary) || !Array.isArray(plan.secondary)) return false;
    if (!plan.secondary.every(isRecommendationActionView)) return false;
    if (plan.progress !== undefined && !isRecommendationProgressView(plan.progress)) return false;
    const hasTopLevelProgress = plan.coverage !== undefined
      || plan.categories !== undefined
      || plan.pacing !== undefined
      || plan.items !== undefined;
    return !hasTopLevelProgress || recommendationProgressFromPlan(plan) !== null;
  }

  /** §5.12: server-owned set progress. The client never recomputes it. */
  /** Shared request/response handling for /transcript calls. */
  private async sendTranscriptRequest(
    body: Record<string, unknown>,
    options: { headers?: Record<string, string>; signal?: AbortSignal } = {}
  ): Promise<{
    responseText: string;
    audioData: ArrayBuffer;
    verdict: 'correct' | 'incorrect' | 'partial' | null;
    /** Index in assistantSegments carrying the committed-answer feedback. */
    verdictSegmentIndex: number | null;
    needsConfirmation: boolean;
    nextItemId: string | null;
    nextQuestion: string | null;
    assistantSegments: string[];
    examRunId: string | null;
    examCompleted: boolean;
    examReport: string | null;
    examReviewId: string | null;
    examStage: 'none' | 'reading' | 'writing' | 'complete' | null;
    modeGoalPending: boolean;
    modeReadyPending: boolean;
    examIntro: ExamIntro | null;
    activityProgress?: ActivityProgressPayload | null;
  }> {
    let response: Response;
    try {
      response = await this.fetchWithAuth('/transcript', {
        method: 'POST',
        headers: options.headers,
        body: JSON.stringify(body),
        signal: options.signal,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        // fetchWithAuth already parsed the server's JSON body. This is an HTTP
        // error from the backend (e.g. a Lambda 500), NOT a CORS/network
        // failure — surface the real message instead of mislabelling it.
        logger.error('[ApiClient] transcript endpoint server error:', {
          status: err.status,
          error: err.message,
          payloadShape: summarizePayloadForLog(err.data),
        });
        throw err;
      }
      logger.error('[ApiClient] transcript endpoint network/CORS exception:', {
        error: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }

    logger.info(`[ApiClient] transcript endpoint HTTP status: ${response.status} ${response.statusText}`);

    const data = await response.json();

    interface InboundPayloadShape {
      responseText?: unknown;
      audioData?: unknown;
      verdict?: unknown;
      verdictSegmentIndex?: unknown;
      needsConfirmation?: unknown;
      nextItemId?: unknown;
      nextQuestion?: unknown;
      assistantSegments?: unknown;
      examRunId?: unknown;
      examCompleted?: unknown;
      examReport?: unknown;
      examReviewId?: unknown;
      examStage?: unknown;
      modeGoalPending?: unknown;
      modeReadyPending?: unknown;
      examIntro?: unknown;
      activityProgress?: unknown;
      error?: string;
    }

    const parsedPayload = data as InboundPayloadShape;

    if (!response.ok || parsedPayload.error) {
      const errMessage = parsedPayload.error || `HTTP ${response.status} ${response.statusText}`;
      logger.error('[ApiClient] transcript endpoint error response from server:', undefined, {
        status: response.status,
        error: errMessage,
        payloadShape: summarizePayloadForLog(data)
      });
      throw new ApiError(`Server Error (${response.status}): ${errMessage}`, response.status, data);
    }

    if (!parsedPayload || typeof parsedPayload.responseText !== 'string' || typeof parsedPayload.audioData !== 'string') {
      logger.error('[ApiClient] Structural Exception in transcript endpoint payload shape:', undefined, { shape: summarizePayloadForLog(data) });
      throw new ApiError('Structural Exception: Invalid response template signature returned from transcript endpoint.', 500, data);
    }

    try {
      const audioBytes = atob(parsedPayload.audioData);
      const audioBuffer = new ArrayBuffer(audioBytes.length);
      const audioView = new Uint8Array(audioBuffer);
      for (let i = 0; i < audioBytes.length; i++) {
        audioView[i] = audioBytes.charCodeAt(i);
      }

      const rawVerdict = parsedPayload.verdict;
      const verdict =
        rawVerdict === 'correct' || rawVerdict === 'incorrect' || rawVerdict === 'partial'
          ? rawVerdict
          : null;
      const needsConfirmation = parsedPayload.needsConfirmation === true;
      const nextItemId = typeof parsedPayload.nextItemId === 'string' ? parsedPayload.nextItemId : null;
      const nextQuestion = typeof parsedPayload.nextQuestion === 'string' ? parsedPayload.nextQuestion : null;
      const assistantSegments = Array.isArray(parsedPayload.assistantSegments)
        ? parsedPayload.assistantSegments.filter((segment): segment is string => typeof segment === 'string' && segment.trim().length > 0)
        : [parsedPayload.responseText];

      logger.info('[ApiClient] transcript endpoint payload parsed and decoded successfully.');
      return {
        responseText: parsedPayload.responseText,
        audioData: audioBuffer,
        verdict,
        verdictSegmentIndex: typeof parsedPayload.verdictSegmentIndex === 'number'
          ? parsedPayload.verdictSegmentIndex
          : null,
        needsConfirmation,
        nextItemId,
        nextQuestion,
        assistantSegments: assistantSegments.length > 0 ? assistantSegments : [parsedPayload.responseText],
        examRunId: typeof parsedPayload.examRunId === 'string' ? parsedPayload.examRunId : null,
        examCompleted: parsedPayload.examCompleted === true,
        examReport: typeof parsedPayload.examReport === 'string' ? parsedPayload.examReport : null,
        examReviewId: typeof parsedPayload.examReviewId === 'string' ? parsedPayload.examReviewId : null,
        examStage: parsedPayload.examStage === 'reading' || parsedPayload.examStage === 'writing' || parsedPayload.examStage === 'complete' || parsedPayload.examStage === 'none' ? parsedPayload.examStage : null,
        modeGoalPending: parsedPayload.modeGoalPending === true,
        modeReadyPending: parsedPayload.modeReadyPending === true,
        examIntro: parseExamIntro(parsedPayload.examIntro),
        activityProgress: parseActivityProgress(parsedPayload.activityProgress),
      };
    } catch (error) {
      logger.error('[ApiClient] Codec Exception decoding audio stream:', undefined, { error: String(error) });
      throw new ApiError(`Codec Exception: Failed to decode base64 audio stream correctly: ${error instanceof Error ? error.message : String(error)}`, 500, data);
    }
  }

  async postTranscript(
    transcript: string,
    conversationWindow: Array<{ role: string; content: string }> = [],
    sessionId?: string | null,
    currentItemId?: string | null,
    confirmationRetryOrOptions?: boolean | { headers?: Record<string, string>; signal?: AbortSignal; voiceId?: string; simulationMode?: SimulationMode; preferredLanguage?: string; openingResponse?: boolean; testVersion?: TestVersion; includeEnglishSimulation?: boolean; examRunId?: string | null; modeGoalResponse?: boolean; modeReady?: boolean; confirmFocus?: boolean; examAction?: MockExamAction; inputMethod?: 'text' | 'voice'; requestId?: string; postExamId?: string | null; focusAreaIds?: string[]; allFocusAreas?: boolean; clientMessageId?: string; answerMessageIds?: string[]; skipEnglishExercise?: boolean; activityId?: string },
    options: { headers?: Record<string, string>; signal?: AbortSignal; voiceId?: string; simulationMode?: SimulationMode; preferredLanguage?: string; openingResponse?: boolean; testVersion?: TestVersion; includeEnglishSimulation?: boolean; examRunId?: string | null; modeGoalResponse?: boolean; modeReady?: boolean; confirmFocus?: boolean; examAction?: MockExamAction; inputMethod?: 'text' | 'voice'; requestId?: string; postExamId?: string | null; focusAreaIds?: string[]; allFocusAreas?: boolean; clientMessageId?: string; answerMessageIds?: string[]; skipEnglishExercise?: boolean; activityId?: string } = {}
  ): Promise<{
    responseText: string;
    audioData: ArrayBuffer;
    verdict: 'correct' | 'incorrect' | 'partial' | null;
    verdictSegmentIndex: number | null;
    needsConfirmation: boolean;
    nextItemId: string | null;
    nextQuestion: string | null;
    assistantSegments: string[];
    examRunId: string | null;
    examCompleted: boolean;
    examReport: string | null;
    examReviewId: string | null;
    examStage: 'none' | 'reading' | 'writing' | 'complete' | null;
    modeGoalPending: boolean;
    modeReadyPending: boolean;
    examIntro: ExamIntro | null;
    activityProgress?: ActivityProgressPayload | null;
  }> {
    let confirmationRetry: boolean | undefined;
    let effectiveOptions = options;
    if (typeof confirmationRetryOrOptions === 'boolean') {
      confirmationRetry = confirmationRetryOrOptions;
    } else if (confirmationRetryOrOptions && typeof confirmationRetryOrOptions === 'object') {
      effectiveOptions = confirmationRetryOrOptions;
    }

    const clientMessageId = effectiveOptions.clientMessageId;

    logger.info('[ApiClient] Dispatching postTranscript request:', {
      transcriptLength: transcript.length,
      windowTurns: conversationWindow.length,
      sessionId,
      voiceId: effectiveOptions.voiceId,
      clientMessageId
    });
    // Kill-forensics marks (sessionStorage survives an iOS process kill): the
    // next boot's previous-document-fate line reports whether the fatal
    // document died waiting for THIS response (submitAt set, no
    // submitResponseAt) or after it arrived. A retry attempt re-marks dispatch
    // and clears the prior response/error so the phase always reflects the
    // LAST attempt. Diagnostics only — never throws, never alters control flow.
    markDocTombstone({
      submitAt: new Date().toISOString(),
      submitResponseAt: null,
      submitErrorAt: null,
    });
    try {
      const result = await this.sendTranscriptRequest(
        {
          transcript,
          conversationWindow,
          sessionId,
          currentItemId,
          confirmationRetry,
          simulationMode: effectiveOptions.simulationMode ?? 'standard',
          preferredLanguage: effectiveOptions.preferredLanguage ?? 'en-US',
          testVersion: effectiveOptions.testVersion ?? '2020',
          includeEnglishSimulation: effectiveOptions.includeEnglishSimulation ?? false,
          ...(effectiveOptions.examRunId ? { examRunId: effectiveOptions.examRunId } : {}),
          ...(effectiveOptions.modeGoalResponse ? { modeGoalResponse: true } : {}),
          ...(effectiveOptions.modeReady ? { modeReady: true } : {}),
          ...(effectiveOptions.confirmFocus ? { confirmFocus: true } : {}),
          ...(effectiveOptions.examAction ? { examAction: effectiveOptions.examAction } : {}),
          ...(effectiveOptions.inputMethod ? { inputMethod: effectiveOptions.inputMethod } : {}),
          ...(effectiveOptions.skipEnglishExercise === true ? { skipEnglishExercise: true } : {}),
          ...(effectiveOptions.requestId ? { requestId: effectiveOptions.requestId } : {}),
          ...(effectiveOptions.focusAreaIds ? { focusAreaIds: effectiveOptions.focusAreaIds } : {}),
          ...(effectiveOptions.allFocusAreas ? { allFocusAreas: true } : {}),
          ...(effectiveOptions.postExamId ? { postExamConversation: true, postExamId: effectiveOptions.postExamId } : {}),
          ...(effectiveOptions.openingResponse ? { openingResponse: true } : {}),
          ...(effectiveOptions.voiceId ? { voiceId: effectiveOptions.voiceId } : {}),
          ...(effectiveOptions.activityId ? { activityId: effectiveOptions.activityId } : {}),
          ...(clientMessageId ? { client_message_id: clientMessageId } : {}),
          ...(effectiveOptions.answerMessageIds?.length ? { answer_message_ids: effectiveOptions.answerMessageIds.slice(0, 2) } : {})
        },
        effectiveOptions
      );
      markDocTombstone({ submitResponseAt: new Date().toISOString() });
      return result;
    } catch (error) {
      markDocTombstone({ submitErrorAt: new Date().toISOString() });
      throw error;
    }
  }

  /**
   * PR-2 (S-6): deterministic summary for one learning activity. The response
   * is server-authored; the client only narrows it and never computes a count.
   */
  async getActivitySummary(activityId: string, signal?: AbortSignal): Promise<{
    activityId: string;
    mode: 'standard' | 'practice' | 'study';
    outcome: 'completed' | 'exited' | 'interrupted' | null;
    answered: number;
    correct: number;
    partial: number;
    incorrect: number;
    firstTry: { eligible: number; clean: number } | null;
    focusAreas: { categoryId: string; title: string; asked: number; correct: number; partial: number; incorrect: number }[];
    dueCount: number | null;
    questionsStudied: number | null;
    position: { index: number; total: number } | null;
    durationMinutes: number | null;
    interrupted: boolean;
    completed: boolean;
    recommendation: RecommendationActionView | null;
    setPlan: ActivitySetPlanView | null;
    options: ActivityNextOption[] | null;
    todayProgress: ActivityTodayProgress | null;
    comeBack: ActivityComeBack | null;
    tomorrow: ActivityTomorrow | null;
  }> {
    const response = await this.fetchWithAuth('/transcript', {
      method: 'POST',
      signal,
      body: JSON.stringify({ activitySummary: true, activityId }),
    });
    const data: unknown = await response.json();
    if (!isRecord(data)
      || data.activityId !== activityId
      || (data.mode !== 'standard' && data.mode !== 'practice' && data.mode !== 'study')
      || !isFiniteNumber(data.answered) || !isFiniteNumber(data.correct)
      || !isFiniteNumber(data.partial) || !isFiniteNumber(data.incorrect)) {
      throw new ApiError('The activity summary response was incomplete.', 500, data);
    }
    return {
      activityId,
      mode: data.mode,
      outcome: data.outcome === 'completed' || data.outcome === 'exited' || data.outcome === 'interrupted'
        ? data.outcome
        : null,
      answered: data.answered,
      correct: data.correct,
      partial: data.partial,
      incorrect: data.incorrect,
      firstTry: isRecord(data.firstTry)
        && isFiniteNumber(data.firstTry.eligible) && isFiniteNumber(data.firstTry.clean)
        ? { eligible: data.firstTry.eligible, clean: data.firstTry.clean }
        : null,
      focusAreas: Array.isArray(data.focusAreas)
        ? data.focusAreas.flatMap((entry) => (
          isRecord(entry)
            && typeof entry.categoryId === 'string' && typeof entry.title === 'string'
            && isFiniteNumber(entry.asked) && isFiniteNumber(entry.correct)
            && isFiniteNumber(entry.partial) && isFiniteNumber(entry.incorrect)
            ? [{
              categoryId: entry.categoryId,
              title: entry.title,
              asked: entry.asked,
              correct: entry.correct,
              partial: entry.partial,
              incorrect: entry.incorrect,
            }]
            : []
        ))
        : [],
      dueCount: isFiniteNumber(data.dueCount) ? data.dueCount : null,
      questionsStudied: isFiniteNumber(data.questionsStudied) ? data.questionsStudied : null,
      position: isRecord(data.position)
        && isFiniteNumber(data.position.index) && isFiniteNumber(data.position.total)
        ? { index: data.position.index, total: data.position.total }
        : null,
      durationMinutes: isFiniteNumber(data.durationMinutes) ? data.durationMinutes : null,
      interrupted: data.interrupted === true,
      completed: data.completed === true,
      recommendation: isRecommendationActionView(data.recommendation) ? data.recommendation : null,
      setPlan: parseSetPlanView(data.setPlan),
      options: parseNextOptions(data.options),
      todayProgress: parseTodayProgress(data.todayProgress),
      comeBack: parseComeBack(data.comeBack),
      tomorrow: parseTomorrow(data.tomorrow),
    };
  }

  async getMockExamFeedback(examId: string, preferredLanguage: string, signal?: AbortSignal): Promise<MockExamReview> {
    const response = await this.fetchWithAuth('/transcript', {
      method: 'POST',
      signal,
      body: JSON.stringify({ examReview: true, examId, preferredLanguage }),
    });
    const data: unknown = await response.json();
    if (!isRecord(data)) {
      throw new ApiError('The exam review response was incomplete.', 500, data);
    }
    const feedback = data.feedback;
    if (typeof data.report !== 'string'
      || !isRecord(feedback)
      || typeof feedback.summary !== 'string'
      || !isStringArray(feedback.strengths)
      || !isStringArray(feedback.suggestions)
      || (feedback.recommendedMode !== 'practice' && feedback.recommendedMode !== 'study')
      || typeof feedback.recommendationReason !== 'string'
      || !isMockExamReviewScorecard(data.scorecard)
      || !isMockExamQuestionOutcomes(data.questionOutcomes)) {
      throw new ApiError('The exam review response was incomplete.', 500, data);
    }
    const recommendedChoice = feedback.recommendedChoice;
    if (recommendedChoice !== undefined
      && recommendedChoice !== 'practice'
      && recommendedChoice !== 'study'
      && recommendedChoice !== 'new_interview'
      && recommendedChoice !== 'finish_for_now') {
      throw new ApiError('The exam review response was incomplete.', 500, data);
    }
    return {
      report: data.report,
      feedback: {
        summary: feedback.summary,
        strengths: feedback.strengths,
        suggestions: feedback.suggestions,
        recommendedMode: feedback.recommendedMode,
        recommendationReason: feedback.recommendationReason,
        ...(recommendedChoice ? { recommendedChoice } : {}),
      },
      scorecard: data.scorecard,
      questionOutcomes: data.questionOutcomes,
      suggestedFocus: parseFocusSuggestions(data.suggestedFocus),
      ...(isMissedFocusAreas(data.missedFocusAreas) ? { missedFocusAreas: data.missedFocusAreas } : {}),
    };
  }

  async synthesizeSpeechText(
    text: string,
    options: { headers?: Record<string, string>; signal?: AbortSignal; voiceId?: string; simulationMode?: SimulationMode; preferredLanguage?: string } = {}
  ): Promise<ArrayBuffer> {
    const result = await this.sendTranscriptRequest({
      speechSynthesis: true,
      speechText: text,
      simulationMode: options.simulationMode ?? 'standard',
      preferredLanguage: options.preferredLanguage ?? 'en-US',
      ...(options.voiceId ? { voiceId: options.voiceId } : {}),
    }, options);
    return result.audioData;
  }

  async postModeTransition(
    sessionId: string,
    currentItemId: string | null,
    options: { headers?: Record<string, string>; voiceId?: string; simulationMode?: SimulationMode; preferredLanguage?: string; testVersion?: TestVersion; includeEnglishSimulation?: boolean } = {}
  ) {
    return this.sendTranscriptRequest({
      modeTransition: true,
      sessionId,
      currentItemId,
      simulationMode: options.simulationMode ?? 'standard',
      preferredLanguage: options.preferredLanguage ?? 'en-US',
      testVersion: options.testVersion ?? '2020',
      includeEnglishSimulation: options.includeEnglishSimulation ?? false,
      ...(options.voiceId ? { voiceId: options.voiceId } : {}),
    }, options);
  }

  /** Select the current question; Standard Interview returns a text-only opening response. */
  async postSessionStart(
    sessionId?: string | null,
    options: { headers?: Record<string, string>; voiceId?: string; simulationMode?: SimulationMode; preferredLanguage?: string; testVersion?: TestVersion; includeEnglishSimulation?: boolean; examAction?: MockExamAction; inputMethod?: 'text' | 'voice'; localHour?: number } = {}
  ): Promise<{
    responseText: string;
    audioData: ArrayBuffer;
    verdict: 'correct' | 'incorrect' | 'partial' | null;
    verdictSegmentIndex: number | null;
    needsConfirmation: boolean;
    nextItemId: string | null;
    nextQuestion: string | null;
    assistantSegments: string[];
    examRunId: string | null;
    examCompleted: boolean;
    examReport: string | null;
    examReviewId: string | null;
    examStage: 'none' | 'reading' | 'writing' | 'complete' | null;
    examIntro: ExamIntro | null;
    modeGoalPending: boolean;
    modeReadyPending: boolean;
  }> {
    logger.info('[ApiClient] Dispatching postSessionStart request:', { sessionId, voiceId: options.voiceId });
    return this.sendTranscriptRequest({
      sessionStart: true,
      sessionId,
      simulationMode: options.simulationMode ?? 'standard',
      preferredLanguage: options.preferredLanguage ?? 'en-US',
      testVersion: options.testVersion ?? '2020',
      includeEnglishSimulation: options.includeEnglishSimulation ?? false,
      ...(options.examAction ? { examAction: options.examAction } : {}),
      ...(options.inputMethod ? { inputMethod: options.inputMethod } : {}),
      ...(options.localHour !== undefined ? { localHour: options.localHour } : {}),
      ...(options.voiceId ? { voiceId: options.voiceId } : {})
    }, options);
  }

  async postSilenceNudge(
    sessionId: string | null,
    currentItemId: string | null,
    options: { headers?: Record<string, string>; signal?: AbortSignal; voiceId?: string; simulationMode?: SimulationMode; preferredLanguage?: string; testVersion?: TestVersion; includeEnglishSimulation?: boolean } = {}
  ): Promise<{
    responseText: string;
    audioData: ArrayBuffer;
    verdict: 'correct' | 'incorrect' | 'partial' | null;
    needsConfirmation: boolean;
    nextItemId: string | null;
    nextQuestion: string | null;
    assistantSegments: string[];
  }> {
    logger.info('[ApiClient] Dispatching postSilenceNudge request:', { sessionId, currentItemId });
    return this.sendTranscriptRequest({
      silenceNudge: true,
      sessionId,
      currentItemId,
      simulationMode: options.simulationMode ?? 'standard',
      preferredLanguage: options.preferredLanguage ?? 'en-US',
      testVersion: options.testVersion ?? '2020',
      includeEnglishSimulation: options.includeEnglishSimulation ?? false,
      ...(options.voiceId ? { voiceId: options.voiceId } : {}),
    }, options);
  }

  /**
   * On-screen (TEXT ONLY, never spoken) welcome banner, fetched when the app
   * loads — independent of starting a practice session. No audio at all, so
   * this is a dedicated, simpler method rather than sendTranscriptRequest
   * (which requires an audioData string and would incorrectly throw here).
   * @param options.localDate - ISO date string (YYYY-MM-DD) in the user's timezone.
   *   The backend uses this to distinguish a first-visit-today from a same-day
   *   returning visit so the welcome message can be appropriately personalised.
   */
  async fetchWelcomeBanner(options: { headers?: Record<string, string>; localDate?: string } = {}): Promise<{ message: string; isNewUser: boolean }> {
    logger.info('[ApiClient] Dispatching fetchWelcomeBanner request.');
    const response = await this.fetchWithAuth('/transcript', {
      method: 'POST',
      headers: options.headers,
      body: JSON.stringify({
        welcomeBanner: true,
        ...(options.localDate ? { localDate: options.localDate } : {}),
      }),
    });

    const data: unknown = await response.json();
    if (!isRecord(data) || typeof data.responseText !== 'string' || typeof data.isNewUser !== 'boolean') {
      throw new ApiError('Structural Exception: Invalid welcome banner response.', 500, data);
    }
    return { message: data.responseText, isNewUser: data.isNewUser };
  }

  /**
   * PR-2 (§S-9, S-13): the report is now written when the day's first activity
   * starts and whenever any activity ends, plus on demand when today's report
   * is opened mid-activity. `reason` is optional; old callers mean
   * `activity_ended` and the server keeps that default.
   */
  async completeSession(
    sessionId: string,
    options: { reason?: 'activity_started' | 'activity_ended' | 'viewed' } = {},
  ): Promise<{ date: string; reportMarkdown: string }> {
    if (!sessionId) {
      throw new Error('Cannot generate a progress report without a saved session ID.');
    }
    try {
      logger.info(`[ApiClient] Dispatching completeSession for sessionId: ${sessionId}`);
      const fullUrl = this.buildRequestUrl('/complete-session');
      const headersInstance = new Headers();
      headersInstance.set('Authorization', `Bearer ${this.token}`);
      headersInstance.set('Content-Type', 'application/json');

      const res = await fetch(fullUrl, {
        method: 'POST',
        headers: headersInstance,
        body: JSON.stringify({ sessionId, ...(options.reason ? { reason: options.reason } : {}) }),
        keepalive: true,
      });
      logger.info(`[ApiClient] completeSession response status: ${res.status}`);

      if (!res.ok) {
        let errorData: unknown;
        try {
          errorData = await res.json();
        } catch {
          errorData = { message: res.statusText };
        }

        logger.error(`[ApiClient] completeSession error response from server for ${sessionId}:`, undefined, {
          status: res.status,
          responseShape: summarizePayloadForLog(errorData),
        });
        throw new ApiError('Session completion failed.', res.status, errorData);
      }
      const data: unknown = await res.json();
      if (!isRecord(data)
        || data.success !== true
        || typeof data.date !== 'string'
        || typeof data.reportMarkdown !== 'string') {
        throw new ApiError('Structural Exception: Invalid session completion response.', 500, data);
      }
      return { date: data.date, reportMarkdown: data.reportMarkdown };
    } catch (error) {
      logger.error(`[ApiClient] Failed to dispatch completeSession for ${sessionId}:`, undefined, {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry): entry is string => typeof entry === 'string');
}

function isRecommendationActionView(value: unknown): value is RecommendationActionView {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.type !== 'string' || !isRecord(value.params)) {
    return false;
  }
  if (value.titleKey !== undefined && typeof value.titleKey !== 'string') return false;
  if (value.ctaKey !== undefined && typeof value.ctaKey !== 'string') return false;
  if (value.reasons !== undefined) {
    if (!Array.isArray(value.reasons) || !value.reasons.every(reason =>
      isRecord(reason) && typeof reason.code === 'string' && isRecord(reason.params))) {
      return false;
    }
  }
  return true;
}

function isRecommendationHistoryPoint(value: unknown): value is RecommendationHistoryPoint {
  return isRecord(value)
    && typeof value.createdAt === 'string'
    && typeof value.stage === 'string'
    && typeof value.coverage === 'number'
    && typeof value.masteredItems === 'number'
    && typeof value.poolSize === 'number'
    && typeof value.testVersion === 'string'
    && typeof value.trigger === 'string';
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

const RECOMMENDATION_ITEM_STATUSES: readonly RecommendationItemStatus[] = [
  'unseen', 'lapsed', 'mastered', 'solid', 'shaky', 'learning',
];

function narrowRecommendationItems(
  value: unknown,
): Record<string, { status: RecommendationItemStatus; dueAt: string | null }> | null {
  if (!isRecord(value)) return null;
  const items: Record<string, { status: RecommendationItemStatus; dueAt: string | null }> = {};
  for (const [itemId, raw] of Object.entries(value)) {
    if (!isRecord(raw)
      || typeof raw.status !== 'string'
      || !(RECOMMENDATION_ITEM_STATUSES as readonly string[]).includes(raw.status)
      || (raw.dueAt !== null && typeof raw.dueAt !== 'string')) {
      return null;
    }
    items[itemId] = { status: raw.status as RecommendationItemStatus, dueAt: raw.dueAt as string | null };
  }
  return items;
}

function isRecommendationReportingView(value: unknown): value is RecommendationReportingView {
  if (!isRecord(value) || value.v !== 1) return false;
  const review = value.review;
  if (!isRecord(review) || !isFiniteNumber(review.dueNow) || !isFiniteNumber(review.reviewAgain)) return false;
  if (!Array.isArray(review.next7) || !review.next7.every((row) => isRecord(row)
    && typeof row.date === 'string' && isFiniteNumber(row.count))) return false;
  const firstTry = value.firstTry30d;
  if (!isRecord(firstTry) || !isFiniteNumber(firstTry.eligible) || !isFiniteNumber(firstTry.clean)) return false;
  if (!Array.isArray(firstTry.weekly) || !firstTry.weekly.every((row) => isRecord(row)
    && typeof row.weekStart === 'string' && isFiniteNumber(row.eligible) && isFiniteNumber(row.clean))) return false;
  const activity = value.activity;
  if (!isRecord(activity) || !isFiniteNumber(activity.activeDaysLast14)) return false;
  if (activity.daysSinceLastMock !== null && !isFiniteNumber(activity.daysSinceLastMock)) return false;
  if (value.simulations !== null) {
    const sims = value.simulations;
    if (!isRecord(sims) || !isFiniteNumber(sims.passMark) || !isFiniteNumber(sims.questionsAsked)) return false;
    if (!Array.isArray(sims.recent) || !sims.recent.every((row) => isRecord(row)
      && typeof row.completedAt === 'string' && isFiniteNumber(row.correct)
      && isFiniteNumber(row.incorrect) && typeof row.passed === 'boolean')) return false;
    if (!Array.isArray(sims.mostMissed) || !sims.mostMissed.every((row) => isRecord(row)
      && typeof row.categoryId === 'string' && typeof row.title === 'string'
      && isFiniteNumber(row.misses) && isFiniteNumber(row.asked))) return false;
  }
  return true;
}

function isRecommendationProgressView(value: unknown): value is RecommendationProgressView {
  if (!isRecord(value)) return false;
  const coverage = value.coverage;
  if (!isRecord(coverage)
    || !isFiniteNumber(coverage.seen)
    || !isFiniteNumber(coverage.mastered)
    || !isFiniteNumber(coverage.poolSize)) {
    return false;
  }
  const pacing = value.pacing;
  if (!isRecord(pacing) || !isFiniteNumber(pacing.proposedWeeklyTarget)) return false;
  if (!Array.isArray(value.categories) || !value.categories.every((category) => {
    if (!isRecord(category)
      || typeof category.categoryId !== 'string'
      || typeof category.title !== 'string'
      || !isFiniteNumber(category.poolSize)
      || !isFiniteNumber(category.seen)
      || !isFiniteNumber(category.coverage)
      || !isFiniteNumber(category.dueCount)) {
      return false;
    }
    const statusCounts = category.statusCounts;
    if (!isRecord(statusCounts)) return false;
    return RECOMMENDATION_ITEM_STATUSES.every((status) => isFiniteNumber(statusCounts[status]));
  })) {
    return false;
  }
  // An optional malformed reporting block is dropped by
  // recommendationProgressFromPlan; it must not invalidate the other facts.
  return narrowRecommendationItems(value.items) !== null;
}

/**
 * The unchanged /recommendations response supplies these facts at the plan's
 * top level. Accept a normalized nested view too, but never synthesize values.
 */
function narrowPacingView(raw: unknown): RecommendationProgressView['pacing'] | null {
  if (!isRecord(raw) || !isFiniteNumber(raw.proposedWeeklyTarget)) return null;
  const explain = parsePacingExplain(raw.explain);
  return {
    proposedWeeklyTarget: raw.proposedWeeklyTarget,
    ...(explain ? { explain } : {}),
  };
}

export function recommendationProgressFromPlan(plan: unknown): RecommendationProgressView | null {
  if (!isRecord(plan)) return null;
  if (plan.progress !== undefined) {
    if (!isRecommendationProgressView(plan.progress)) return null;
    const { reporting, ...progress } = plan.progress;
    const pacing = narrowPacingView(progress.pacing);
    if (!pacing) return null;
    const normalized = { ...progress, pacing };
    return isRecommendationReportingView(reporting) ? { ...normalized, reporting } : normalized;
  }
  const { coverage, categories, pacing, items } = plan;
  if (!isRecord(coverage) || !Array.isArray(categories) || !isRecord(pacing)) return null;
  const narrowPacing = narrowPacingView(pacing);
  if (!narrowPacing) return null;
  const factView = {
    coverage,
    categories,
    pacing: narrowPacing,
    items,
  };
  if (!isRecommendationProgressView(factView)) return null;
  const narrowItems = narrowRecommendationItems(items);
  if (!narrowItems) return null;
  return {
    coverage: factView.coverage,
    categories: factView.categories,
    pacing: factView.pacing,
    items: narrowItems,
    ...(isRecommendationReportingView(plan.reporting) ? { reporting: plan.reporting } : {}),
  };
}

/** F-17 PR-14b: accept only a server-owned focus shape; never synthesize one. */
export function recommendationFocusFromPlan(plan: unknown): RecommendationFocusView | null {
  if (!isRecord(plan) || !isRecord(plan.sessionPlan) || !isRecord(plan.sessionPlan.focus)) return null;
  const { all, categoryIds } = plan.sessionPlan.focus;
  if (typeof all !== 'boolean' || !isStringArray(categoryIds) || categoryIds.length > 3) return null;
  return { categoryIds: [...categoryIds], all };
}

function parseExamIntro(value: unknown): ExamIntro | null {
  if (!isRecord(value)
    || (value.kind !== 'first-time' && value.kind !== 'returning' && value.kind !== 'resume')
    || typeof value.icebreaker !== 'string'
    || typeof value.facts !== 'string'
    || typeof value.readyPrompt !== 'string'
    || !isStringArray(value.rules)) {
    return null;
  }
  return {
    kind: value.kind,
    icebreaker: value.icebreaker,
    facts: value.facts,
    rules: value.rules,
    readyPrompt: value.readyPrompt,
  };
}

function parseFocusSuggestions(value: unknown): MockExamFocusSuggestion[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((entry): entry is MockExamFocusSuggestion => isRecord(entry)
      && typeof entry.id === 'string'
      && typeof entry.label === 'string')
    .slice(0, 3);
}

function isMockExamReviewScorecard(value: unknown): value is MockExamReviewScorecard {
  if (!isRecord(value) || (value.testVersion !== '2008' && value.testVersion !== '2020')
    || !isRecord(value.civics) || !isRecord(value.english)) {
    return false;
  }
  const { correct, incorrect, total, accuracyPercent, passAt, thresholdReached } = value.civics;
  const partial = value.civics.partial;
  const { included, readingOutcome, writingOutcome } = value.english;
  const isCount = (entry: unknown): entry is number => Number.isInteger(entry) && Number(entry) >= 0;
  const isOutcome = (entry: unknown): entry is 'passed' | 'not_passed' | 'skipped' | 'not_required' | null => entry === null || entry === 'passed' || entry === 'not_passed' || entry === 'skipped' || entry === 'not_required';

  return isCount(correct)
    && isCount(incorrect)
    && isCount(total)
    && (partial === undefined || isCount(partial))
    && isCount(accuracyPercent)
    && isCount(passAt)
    && passAt > 0
    && typeof thresholdReached === 'boolean'
    && thresholdReached === (Number(correct) >= passAt)
    && total === correct + incorrect
    && accuracyPercent <= 100
    && typeof included === 'boolean'
    && (readingOutcome === undefined || isOutcome(readingOutcome))
    && (writingOutcome === undefined || isOutcome(writingOutcome));
}

function isMissedFocusAreas(value: unknown): value is MockExamFocusAreaMiss[] {
  return Array.isArray(value) && value.every((entry: unknown) => isRecord(entry)
    && typeof entry.categoryId === 'string'
    && typeof entry.title === 'string'
    && Number.isInteger(entry.missed) && Number(entry.missed) >= 0
    && Number.isInteger(entry.partial) && Number(entry.partial) >= 0
    && Number.isInteger(entry.asked) && Number(entry.asked) > 0);
}

function isMockExamQuestionOutcomes(value: unknown): value is MockExamQuestionOutcome[] {
  return Array.isArray(value) && value.every((entry: unknown) => {
    if (!isRecord(entry)
      || typeof entry.question !== 'string'
      || (entry.verdict !== 'correct' && entry.verdict !== 'incorrect' && entry.verdict !== 'partial')) {
      return false;
    }
    if ((entry.focusCategoryId !== undefined && entry.focusCategoryId !== null && typeof entry.focusCategoryId !== 'string')
      || (entry.youSaid !== undefined && entry.youSaid !== null && !isStringArray(entry.youSaid))) return false;
    return entry.acceptableAnswers === null || isStringArray(entry.acceptableAnswers);
  });
}
