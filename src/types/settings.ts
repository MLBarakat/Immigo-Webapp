export type ThemeOption = 'light' | 'dark';
export type MicMode = 'voice_activity' | 'push_to_talk';
export type BargeIn = 'relaxed' | 'balanced' | 'aggressive';
export type ProgressReportFrequency = 'after_session' | 'daily' | 'weekly' | 'monthly';
export type FontSize =
  | 'extra-small'
  | 'small'
  | 'default'
  | 'large'
  | 'extra-large'
  | 'xs'
  | 'sm'
  | 'md'
  | 'lg'
  | 'xl';

export type OnboardingStatus = 'not_started' | 'in_progress' | 'skipped' | 'completed';
export type PreferredLearningMode = 'standard' | 'practice' | 'study';
export type LearningMotivation =
  | 'pass_interview'
  | 'learn_civics'
  | 'practice_english'
  | 'build_confidence';
export type InterviewTimeframe =
  | 'within_1_month'
  | 'one_to_three_months'
  | 'over_3_months'
  | 'awaiting_notice';
export type SelfRatedCivics = 'almost_none' | 'some' | 'most' | 'nearly_all';
export type SpokenEnglishLevel =
  | 'just_starting'
  | 'slow_simple'
  | 'conversational'
  | 'fluent';
export type N400FilingWindow =
  | 'before_2025_10_20'
  | 'on_or_after_2025_10_20'
  | 'not_filed'
  | 'unsure';
export type AgeResidencyException =
  | 'none'
  | 'exception_50_20'
  | 'exception_55_15'
  | 'special_65_20';

export interface UserSettings {
  language: string;
  theme: ThemeOption;
  ai_voice_id?: string;
  live_feedback_enabled: boolean;
  mic_mode: MicMode;
  barge_in: BargeIn;
  progress_report_frequency: ProgressReportFrequency;
  font_size?: FontSize;
  has_seen_welcome?: boolean;
  onboarding_status?: OnboardingStatus;
  onboarding_completed_at?: string | null;
  onboarding_skipped_at?: string | null;
  preferred_mode?: PreferredLearningMode | null;
  mic_consent_version?: string | null;
  /** Daily practice reminder preferences. */
  notifications_enabled?: boolean;
  reminder_time?: string;
  /** Persisted AudioDeviceInfo.deviceId values. Empty string = system default. */
  input_device_id?: string | null;
  output_device_id?: string | null;
  /** Account home state, used to suggest a time zone. */
  location_state?: string | null;
  /** IANA time zone that defines the user's daily learning-session boundary. */
  account_timezone?: string | null;
  /** Optional account-level learning focus shared by Practice and Study modes. */
  learning_goal?: string | null;
  /** Optional weekly graded-answer target; null means tracking is disabled. */
  weekly_graded_answer_target?: number | null;
  /** Account-wide Question Bank selection; null lets legacy browser preferences migrate once. */
  question_bank_test_version?: '2008' | '2020' | null;
  include_english_simulation?: boolean | null;
  /** Learner-profile questionnaire answers. Bands only; no exact dates or ages. */
  learning_motivation?: LearningMotivation | null;
  interview_timeframe?: InterviewTimeframe | null;
  self_rated_civics?: SelfRatedCivics | null;
  spoken_english_level?: SpokenEnglishLevel | null;
  n400_filing_window?: N400FilingWindow | null;
  age_residency_exception?: AgeResidencyException | null;
  /** Time of the most recent learner-profile write; anchors the timeframe countdown. */
  learning_profile_updated_at?: string | null;
  learning_profile_version?: number | null;
  /** Persisted per-device-class layout preferences (§3.4). Excluded from
   * settingsToRow — written only by patchWorkspaceLayout CAS updates. */
  workspace_layout?: WorkspaceLayout | null;
  workspace_layout_rev?: number | null;
}

/** Flat layout shape, version 1 (§3.4). Keys the learner actually changed are
 * stored; missing keys fall back to §3.5 defaults for that device class and
 * height bucket. Unknown keys and non-boolean values are dropped on read. */
export interface WorkspaceLayout {
  v: number;
  desktop: WorkspaceLayoutDevice;
  mobile: WorkspaceLayoutDevice;
}

export interface WorkspaceLayoutDevice {
  [key: string]: boolean;
}

/**
 * D4a: resolve the account-wide English practice preference.
 * - An explicit saved value (including `false`) always wins, preserving the
 *   protected invariant that saved-off values are respected.
 * - A legacy browser-local value migrates once when the DB value is null.
 * - When nothing has ever been saved (DB null and no legacy local value),
 *   default ON. Previously only `onboarding_status === 'not_started'` got on.
 */
export function resolveIncludeEnglishSimulation(
  dbValue: boolean | null | undefined,
  legacyLocal: string | null,
): boolean {
  if (dbValue !== null && dbValue !== undefined) return dbValue;
  if (legacyLocal !== null) return legacyLocal === 'true';
  return true;
}

export const DEFAULT_USER_SETTINGS: UserSettings = {
  language: 'en-US',
  theme: 'light',
  ai_voice_id: 'Ruth',
  live_feedback_enabled: true,
  mic_mode: 'voice_activity',
  barge_in: 'balanced',
  progress_report_frequency: 'after_session',
  font_size: 'default',
  has_seen_welcome: false,
  onboarding_status: 'not_started',
  onboarding_completed_at: null,
  onboarding_skipped_at: null,
  preferred_mode: null,
  mic_consent_version: null,
  notifications_enabled: false,
  reminder_time: '19:00',
  input_device_id: null,
  output_device_id: null,
  location_state: null,
  account_timezone: 'UTC',
  learning_goal: null,
  weekly_graded_answer_target: null,
  question_bank_test_version: null,
  include_english_simulation: null,
  learning_motivation: null,
  interview_timeframe: null,
  self_rated_civics: null,
  spoken_english_level: null,
  n400_filing_window: null,
  age_residency_exception: null,
  learning_profile_updated_at: null,
  learning_profile_version: null,
  workspace_layout: null,
  workspace_layout_rev: null,
};
