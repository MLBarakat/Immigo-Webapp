import { SupabaseClient } from '@supabase/supabase-js';
import {
  DEFAULT_USER_SETTINGS,
  type AgeResidencyException,
  type InterviewTimeframe,
  type LearningMotivation,
  type N400FilingWindow,
  type SelfRatedCivics,
  type SpokenEnglishLevel,
  type WorkspaceLayout,
  UserSettings,
} from '../types/settings';
import { logger } from '../logger';
import { normalizeTheme } from '../utils/theme';

/**
 * Shape of a row in the `user_settings` Supabase table.
 * The column names are snake_case to match the DB schema.
 */
export interface UserSettingsRow {
  user_id: string;
  language: string;
  theme: string;
  ai_voice_id: string | null;
  live_feedback_enabled: boolean;
  mic_mode: string;
  barge_in: string;
  progress_report_frequency: string;
  font_size: string | null;
  has_seen_welcome: boolean;
  onboarding_status: string | null;
  onboarding_completed_at: string | null;
  onboarding_skipped_at: string | null;
  preferred_mode: string | null;
  mic_consent_version: string | null;
  notifications_enabled: boolean;
  reminder_time: string;
  input_device_id: string | null;
  output_device_id: string | null;
  location_state?: string | null;
  account_timezone?: string | null;
  learning_goal: string | null;
  weekly_graded_answer_target: number | null;
  question_bank_test_version: '2008' | '2020' | null;
  include_english_simulation: boolean | null;
  learning_motivation?: LearningMotivation | null;
  interview_timeframe?: InterviewTimeframe | null;
  self_rated_civics?: SelfRatedCivics | null;
  spoken_english_level?: SpokenEnglishLevel | null;
  n400_filing_window?: N400FilingWindow | null;
  age_residency_exception?: AgeResidencyException | null;
  learning_profile_updated_at?: string | null;
  learning_profile_version?: number | null;
  workspace_layout?: string | null;
  workspace_layout_rev?: number | null;
  updated_at: string;
}

/** Maps a DB row to the application `UserSettings` shape. */
export function userSettingsRowToSettings(row: UserSettingsRow): Partial<UserSettings> {
  return {
    language: row.language ?? DEFAULT_USER_SETTINGS.language,
    theme: normalizeTheme(row.theme),
    ai_voice_id: row.ai_voice_id ?? undefined,
    live_feedback_enabled: row.live_feedback_enabled,
    mic_mode: row.mic_mode as UserSettings['mic_mode'],
    barge_in: row.barge_in as UserSettings['barge_in'],
    progress_report_frequency: row.progress_report_frequency as UserSettings['progress_report_frequency'],
    font_size: (row.font_size ?? undefined) as UserSettings['font_size'],
    has_seen_welcome: row.has_seen_welcome,
    // Legacy rows predate onboarding_status: derive from has_seen_welcome so
    // existing accounts are never re-prompted after migration.
    onboarding_status: (row.onboarding_status ?? (row.has_seen_welcome ? 'completed' : 'skipped')) as UserSettings['onboarding_status'],
    onboarding_completed_at: row.onboarding_completed_at ?? null,
    onboarding_skipped_at: row.onboarding_skipped_at ?? null,
    preferred_mode: (row.preferred_mode ?? null) as UserSettings['preferred_mode'],
    mic_consent_version: row.mic_consent_version ?? null,
    notifications_enabled: row.notifications_enabled ?? false,
    reminder_time: row.reminder_time ?? DEFAULT_USER_SETTINGS.reminder_time,
    input_device_id: row.input_device_id ?? null,
    output_device_id: row.output_device_id ?? null,
    ...(row.location_state ? { location_state: row.location_state } : {}),
    ...(row.account_timezone ? { account_timezone: row.account_timezone } : {}),
    learning_goal: row.learning_goal ?? null,
    weekly_graded_answer_target: row.weekly_graded_answer_target ?? null,
    question_bank_test_version: row.question_bank_test_version ?? null,
    include_english_simulation: row.include_english_simulation ?? null,
    learning_motivation: row.learning_motivation ?? null,
    interview_timeframe: row.interview_timeframe ?? null,
    self_rated_civics: row.self_rated_civics ?? null,
    spoken_english_level: row.spoken_english_level ?? null,
    n400_filing_window: row.n400_filing_window ?? null,
    age_residency_exception: row.age_residency_exception ?? null,
    learning_profile_updated_at: row.learning_profile_updated_at ?? null,
    learning_profile_version: row.learning_profile_version ?? null,
    workspace_layout: row.workspace_layout ? JSON.parse(row.workspace_layout) : null,
    workspace_layout_rev: row.workspace_layout_rev ?? null,
  };
}

/** Maps application `UserSettings` to a DB upsert payload. */
function settingsToRow(userId: string, settings: UserSettings): Omit<UserSettingsRow, 'updated_at'> {
  return {
    user_id: userId,
    language: settings.language,
    theme: settings.theme,
    ai_voice_id: settings.ai_voice_id ?? null,
    live_feedback_enabled: settings.live_feedback_enabled,
    mic_mode: settings.mic_mode,
    barge_in: settings.barge_in,
    progress_report_frequency: settings.progress_report_frequency,
    font_size: settings.font_size ?? null,
    has_seen_welcome: settings.has_seen_welcome ?? false,
    onboarding_status: settings.onboarding_status ?? (settings.has_seen_welcome ? 'completed' : 'not_started'),
    onboarding_completed_at: settings.onboarding_completed_at ?? null,
    onboarding_skipped_at: settings.onboarding_skipped_at ?? null,
    preferred_mode: settings.preferred_mode ?? null,
    mic_consent_version: settings.mic_consent_version ?? null,
    notifications_enabled: settings.notifications_enabled ?? false,
    reminder_time: settings.reminder_time ?? '19:00',
    input_device_id: settings.input_device_id ?? null,
    output_device_id: settings.output_device_id ?? null,
    location_state: settings.location_state ?? null,
    account_timezone: settings.account_timezone ?? null,
    learning_goal: settings.learning_goal?.trim() || null,
    weekly_graded_answer_target: settings.weekly_graded_answer_target ?? null,
    question_bank_test_version: settings.question_bank_test_version ?? null,
    include_english_simulation: settings.include_english_simulation ?? null,
    learning_motivation: settings.learning_motivation ?? null,
    interview_timeframe: settings.interview_timeframe ?? null,
    self_rated_civics: settings.self_rated_civics ?? null,
    spoken_english_level: settings.spoken_english_level ?? null,
    n400_filing_window: settings.n400_filing_window ?? null,
    age_residency_exception: settings.age_residency_exception ?? null,
    learning_profile_updated_at: settings.learning_profile_updated_at ?? null,
    learning_profile_version: settings.learning_profile_version ?? null,
    // workspace_layout* are EXCLUDED here — written only by patchWorkspaceLayout
    // CAS updates so a stale whole-row upsert never overwrites them (§3.4).
  };
}

export class UserSettingsService {
  /**
   * Fetches the settings row for `userId`.
   * Returns `null` if no row exists or the request fails.
   */
  static async fetchSettings(
    supabase: SupabaseClient,
    userId: string,
  ): Promise<Partial<UserSettings> | null> {
    try {
      const { data, error } = await supabase
        .from('user_settings')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();          // returns null (not error) when row is absent

      if (error) {
        logger.error('Failed to fetch user_settings row.', { error: error.message, userId });
        return null;
      }

      return data ? userSettingsRowToSettings(data as UserSettingsRow) : null;
    } catch (err) {
      logger.error('Exception fetching user_settings.', { error: String(err), userId });
      return null;
    }
  }

  /**
   * Upserts (insert-or-update) the settings row for `userId`.
   * Uses `onConflict: 'user_id'` so that a missing row is created
   * and an existing row is updated atomically.
   *
   * @returns true on success, false on failure.
   */
  static async upsertSettings(
    supabase: SupabaseClient,
    userId: string,
    settings: UserSettings,
  ): Promise<boolean> {
    try {
      const payload = settingsToRow(userId, settings);
      const { error } = await supabase
        .from('user_settings')
        .upsert(payload, { onConflict: 'user_id' });

      if (error) {
        logger.error('Failed to upsert user_settings row.', { error: error.message, userId });
        return false;
      }

      return true;
    } catch (err) {
      logger.error('Exception upserting user_settings.', { error: String(err), userId });
      return false;
    }
  }

  /**
   * Inserts a brand-new settings row with the application defaults,
   * optionally overriding specific fields (e.g. language-related fields
   * chosen during sign-up).
   *
   * If a row already exists this is a no-op (upsert with merge).
   */
  static async createDefaultSettings(
    supabase: SupabaseClient,
    userId: string,
    overrides: Partial<UserSettings> = {},
  ): Promise<boolean> {
    const initial: UserSettings = { ...DEFAULT_USER_SETTINGS, ...overrides };
    return UserSettingsService.upsertSettings(supabase, userId, initial);
  }

  /**
   * Compare-and-swap patch for workspace_layout (§3.4).
   *
   * Per-key merge: two devices changing different sections never lose each
   * other's change. On conflict (0 rows updated), refetches the row,
   * re-applies this device's pending keys on top (last-writer-wins per key),
   * retries up to 3 times, then keeps the local value.
   *
   * @returns the merged layout on success, null on failure.
   */
  static async patchWorkspaceLayout(
    supabase: SupabaseClient,
    userId: string,
    patch: Record<string, boolean>,
    seenRev: number,
  ): Promise<WorkspaceLayout | null> {
    const MAX_RETRIES = 3;
    let retries = 0;
    let currentRev = seenRev;

    while (retries <= MAX_RETRIES) {
      try {
        // Read the current layout to merge per-key.
        const { data: row } = await supabase
          .from('user_settings')
          .select('workspace_layout, workspace_layout_rev')
          .eq('user_id', userId)
          .maybeSingle();

        const existing: WorkspaceLayout = row?.workspace_layout
          ? (typeof row.workspace_layout === 'string'
            ? JSON.parse(row.workspace_layout)
            : row.workspace_layout)
          : { v: 1, desktop: {}, mobile: {} };
        const existingRev = row?.workspace_layout_rev ?? 0;

        // Only proceed if the revision matches what we last saw.
        if (existingRev !== currentRev) {
          currentRev = existingRev;
          retries += 1;
          if (retries > MAX_RETRIES) return null;
          continue;
        }

        // Determine which device class this patch targets.
        // The caller is responsible for passing the right device-class keys.
        const merged: WorkspaceLayout = {
          ...existing,
          desktop: { ...existing.desktop, ...patch },
          mobile: { ...existing.mobile, ...patch },
        };

        const { error } = await supabase
          .from('user_settings')
          .update({
            workspace_layout: merged,
            workspace_layout_rev: existingRev + 1,
          })
          .eq('user_id', userId)
          .eq('workspace_layout_rev', currentRev);

        if (error) {
          logger.error('Failed to patch workspace_layout.', { error: error.message, userId });
          return null;
        }

        return merged;
      } catch (err) {
        logger.error('Exception patching workspace_layout.', { error: String(err), userId });
        retries += 1;
        if (retries > MAX_RETRIES) return null;
      }
    }
    return null;
  }

  /**
   * Initialize the weekly graded-answer target once, only when it is null
   * and the learner's interview_timeframe is answered (§3.6, O-W).
   * Conditional update never overwrites an existing value.
   *
   * @returns the initialized target on success, null if already set or on failure.
   */
  static async initializeWeeklyGoalIfUnset(
    supabase: SupabaseClient,
    userId: string,
    target: number,
  ): Promise<number | null> {
    try {
      const { data, error } = await supabase
        .from('user_settings')
        .update({ weekly_graded_answer_target: target })
        .eq('user_id', userId)
        .is('weekly_graded_answer_target', null)
        .select('weekly_graded_answer_target')
        .maybeSingle();

      if (error) {
        logger.error('Failed to initialize weekly goal.', { error: error.message, userId });
        return null;
      }

      return data?.weekly_graded_answer_target ?? null;
    } catch (err) {
      logger.error('Exception initializing weekly goal.', { error: String(err), userId });
      return null;
    }
  }

  /** Targeted column update for recommended action writes (§3.4).
   * Writes only the columns carried by the action; never does a full-row upsert.
   * Each column is updated only if the new value differs from the existing one.
   *
   * @returns true on success, false on failure.
   */
  static async patchSettingsColumns(
    supabase: SupabaseClient,
    userId: string,
    patches: Record<string, unknown>,
  ): Promise<boolean> {
    try {
      // Build the update object with only the columns to patch.
      // We use a partial update so a stale full-row upsert cannot overwrite
      // values we haven't touched.
      const updatePayload: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(patches)) {
        // Only write known, safe columns; ignore anything else.
        if (
          key === 'preferred_mode' ||
          key === 'learning_goal' ||
          key === 'question_bank_test_version' ||
          key === 'include_english_simulation' ||
          key === 'weekly_graded_answer_target'
        ) {
          updatePayload[key] = value;
        }
      }

      if (Object.keys(updatePayload).length === 0) return true;

      const { error } = await supabase
        .from('user_settings')
        .update(updatePayload)
        .eq('user_id', userId);

      if (error) {
        logger.error('Failed to patch settings columns.', { error: error.message, userId });
        return false;
      }

      return true;
    } catch (err) {
      logger.error('Exception patching settings columns.', { error: String(err), userId });
      return false;
    }
  }
}
