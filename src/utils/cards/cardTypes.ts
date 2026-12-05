import type {
  RecommendationActionView,
  RecommendationProgressView,
} from '../../services/apiClient';
import type { RecommendationMessageAction } from '../../context/conversationContextTypes';
import type { InProgressMockExam } from '../../services/mockExamService';
import type { LiveSessionStats } from '../../services/liveProgressService';

export type CardType = 'daily_brief' | 'resume_interview' | 'interview_report';
export type CardSlot = 'banner' | 'sheet';

export const CARD_SLOT: Record<CardType, CardSlot> = {
  daily_brief: 'banner',
  resume_interview: 'banner',
  interview_report: 'sheet',
};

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
}

export interface ResumePayload {
  exam: InProgressMockExam;
  answered: number;
  remaining: number;
}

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
  | { kind: 'session_started' };

export interface CardState {
  ownerUserId: string | null;
  accountDate: string;
  daily: 'idle' | 'presented' | 'acted' | 'dismissed' | 'superseded';
  resumeDismissedThisLoad: boolean;
  pendingAutoReportExamId: string | null;
  activeReportExamId: string | null;
  autoOpenedExamIds: readonly string[];
}

export type ResolvedCard =
  | { type: 'daily_brief'; id: string; payload: DailyBriefPayload }
  | { type: 'resume_interview'; id: string; payload: ResumePayload | ResumeErrorPayload }
  | { type: 'interview_report'; id: string; payload: { examId: string } };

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
