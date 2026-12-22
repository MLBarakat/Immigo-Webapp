import type {
  ActivityComeBack,
  ActivityNextOption,
  ActivitySetPlanView,
  ActivityTodayProgress,
  ActivityTomorrow,
  RecommendationActionView,
  RecommendationProgressView,
} from '../../services/apiClient';
import type { RecommendationMessageAction } from '../../context/conversationContextTypes';
import type { InProgressMockExam } from '../../services/mockExamService';
import type { LiveSessionStats } from '../../services/liveProgressService';

export type CardType =
  | 'daily_brief'
  | 'resume_interview'
  | 'interview_report'
  | 'session_summary'
  | 'activity_in_progress'
  | 'welcome_back'
  | 'interview_not_started';
export type CardSlot = 'banner' | 'sheet';

export const CARD_SLOT: Record<CardType, CardSlot> = {
  daily_brief: 'banner',
  resume_interview: 'banner',
  interview_report: 'sheet',
  session_summary: 'banner',
  activity_in_progress: 'banner',
  welcome_back: 'banner',
  interview_not_started: 'banner',
};

/** §3.12 order; the sheet report is resolved before any banner. */
export const CARD_ORDER: readonly CardType[] = [
  'resume_interview',
  'interview_report',
  'activity_in_progress',
  'session_summary',
  'welcome_back',
  'daily_brief',
  'interview_not_started',
];

export interface DailyBriefCategorySnapshot {
  categoryId: string;
  title: string;
  poolSize: number;
  seen: number;
  statusCounts: Record<'unseen' | 'lapsed' | 'mastered' | 'solid' | 'shaky' | 'learning', number>;
  dueCount: number;
}

export interface DailyBriefReportSnapshot {
  id: string;
  date: string;
}

export interface DailyBriefPayload {
  snapshotId: string | null;
  engineMode: 'on' | 'off';
  actions: readonly RecommendationMessageAction[];
  coverage?: RecommendationProgressView['coverage'];
  weeklyProgress?: LiveSessionStats;
  weeklyTarget?: number;
  coachNote?: string;
  degraded: boolean;
  categories?: DailyBriefCategorySnapshot[];
  strong?: number;
  seen?: number;
  poolSize?: number;
  dueCount?: number;
  focusToday?: DailyBriefCategorySnapshot[];
  yesterdayReport?: DailyBriefReportSnapshot;
  /** §3.10 Yesterday strip; omitted when nothing happened yesterday. */
  yesterday?: DailyBriefYesterday | null;
  /** Plan v4 §5.8: the earliest return window with enough due items. */
  comeBack?: ActivityComeBack | null;
}

export interface ResumePayload {
  exam: InProgressMockExam;
  answered: number;
  remaining: number;
  /** §3.5 additions. All optional so an older cached payload still renders. */
  examId?: string;
  testVersion?: '2008' | '2020';
  correct?: number;
  incorrect?: number;
  neededToPass?: number;
  remainingMax?: number;
  failRemaining?: number;
  maxQuestions?: number;
  verdictSequence?: ('correct' | 'partial' | 'incorrect')[];
  includeEnglish?: boolean;
  pausedAt?: string | null;
  versionDiffers?: boolean;
  recommendation?: RecommendationMessageAction | null;
  warmUp?: { action: RecommendationMessageAction; dueCount: number } | null;
}

export interface ActivitySummaryFocusArea {
  categoryId: string;
  title: string;
  asked: number;
  correct: number;
  partial: number;
  incorrect: number;
  strongDelta?: number | null;
}

/** Server `activity_summary` for one activity (§3.7, S-6). */
export interface ActivitySummaryPayload {
  activityId: string;
  mode: 'standard' | 'practice' | 'study';
  outcome: 'completed' | 'exited' | 'interrupted';
  answered: number;
  correct: number;
  partial: number;
  incorrect: number;
  firstTry: { eligible: number; clean: number } | null;
  focusAreas: ActivitySummaryFocusArea[];
  dueCount: number | null;
  questionsStudied: number | null;
  position: { index: number; total: number } | null;
  durationMinutes: number | null;
  interrupted: boolean;
  completed: boolean;
  recommendation?: RecommendationMessageAction | null;
  /** §5.12: frozen set plan, next options, today's budget, come-back and tomorrow. */
  setPlan?: ActivitySetPlanView | null;
  options?: ActivityNextOption[] | null;
  todayProgress?: ActivityTodayProgress | null;
  comeBack?: ActivityComeBack | null;
  tomorrow?: ActivityTomorrow | null;
}

export interface ActivityInProgressPayload {
  activityId: string;
  mode: 'practice' | 'study';
  focusCategoryIds: string[];
  answered: number;
  lastActivityAt: string;
}

export interface WelcomeBackPayload {
  weeklyAnswered: number | null;
  weeklyTarget: number | null;
  today:
    | { kind: 'interview'; passed: boolean; correct: number; asked: number }
    | { kind: 'practice'; answered: number; correct: number }
    | null;
  savedNextStep: {
    action: RecommendationMessageAction;
    decidedAt: string;
    missed: { title: string; count: number }[];
  } | null;
  /** Plan v4 §5.8: the earliest return window with enough due items. */
  comeBack?: ActivityComeBack | null;
  recommendation: RecommendationMessageAction | null;
  dueCount: number | null;
  strongDelta: number | null;
  /** Account-local days since the last non-interrupted ended activity; null for same-day returns. */
  gapDays: number | null;
}

export interface InterviewNotStartedPayload {
  simulationsThisWeek: number | null;
  passedThisWeek: number | null;
  weeklyAnswered: number | null;
  weeklyTarget: number | null;
  primary: RecommendationMessageAction | null;
}

export type DailyBriefYesterday =
  | { kind: 'interview_completed'; passed: boolean; correct: number; asked: number; mostMissed: { title: string; count: number }[]; savedChoice: string | null }
  | { kind: 'interview_paused'; answered: number }
  | { kind: 'practice'; answered: number; correct: number; strongArea: string | null; strongDelta: number | null }
  | { kind: 'study'; answered: number };

export interface ResumeErrorPayload {
  kind: 'error';
}

export type DailyPlanSnapshot = DailyBriefPayload;

export interface CardContext {
  userId: string | null;
  accountDate: string;
  authReady: boolean;
  onboardingTerminal: boolean;
  onboardingHandoffPending: boolean;
  isSessionActive: boolean;
  isAssistantBusy: boolean;
  focusGatePending: boolean;
  lookup: 'checking' | 'ready' | 'error';
  unfinished: ResumePayload | null;
  engineMode: 'on' | 'off' | 'unknown';
  dailyPlan: DailyPlanSnapshot | null;
  /** PR-2 card signals (all optional so older callers keep working). */
  activityInProgress?: ActivityInProgressPayload | null;
  sessionSummary?: ActivitySummaryPayload | null;
  welcomeBack?: WelcomeBackPayload | null;
  interviewNotStarted?: InterviewNotStartedPayload | null;
}

export type CardSignal =
  | { kind: 'user_changed'; userId: string | null }
  | { kind: 'day_changed'; accountDate: string }
  | { kind: 'exam_completed'; examId: string }
  | { kind: 'auto_open_ready'; examId: string }
  | { kind: 'report_requested'; examId: string }
  | { kind: 'report_closed'; examId: string }
  | { kind: 'banner_dismissed'; card: 'daily_brief' | 'resume_interview' }
  | { kind: 'daily_presented' }
  | {
    kind: 'daily_restored';
    status: 'presented' | 'acted' | 'dismissed' | 'superseded' | null;
  }
  | { kind: 'daily_acted' }
  | { kind: 'banner_shown'; card: 'session_summary' | 'welcome_back' }
  | { kind: 'session_started' }
  | { kind: 'activity_dismissed'; card: string };

export interface CardState {
  ownerUserId: string | null;
  accountDate: string;
  daily: 'idle' | 'presented' | 'acted' | 'dismissed' | 'superseded';
  resumeDismissedThisLoad: boolean;
  pendingAutoReportExamId: string | null;
  activeReportExamId: string | null;
  autoOpenedExamIds: readonly string[];
  /** Canonical full resolved card ids (e.g. `session_summary:activity-9`) dismissed this load. */
  dismissedActivityCards: readonly string[];
}

export type ResolvedCard =
  | { type: 'daily_brief'; id: string; payload: DailyBriefPayload }
  | { type: 'resume_interview'; id: string; payload: ResumePayload | ResumeErrorPayload }
  | { type: 'interview_report'; id: string; payload: { examId: string } }
  | { type: 'session_summary'; id: string; payload: ActivitySummaryPayload }
  | { type: 'activity_in_progress'; id: string; payload: ActivityInProgressPayload }
  | { type: 'welcome_back'; id: string; payload: WelcomeBackPayload }
  | { type: 'interview_not_started'; id: string; payload: InterviewNotStartedPayload };

export interface ResolvedCards {
  sheet: ResolvedCard | null;
  banner: ResolvedCard | null;
}

export interface StoredDailyBrief {
  v: 1;
  status: 'presented' | 'acted' | 'dismissed' | 'superseded';
  snapshotId: string | null;
  actions: RecommendationActionView[];
  coverage?: RecommendationProgressView['coverage'];
  coachNote?: string;
}
