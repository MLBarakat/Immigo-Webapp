import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { UserSettingsService, userSettingsRowToSettings } from '../userSettingsService';
import { DEFAULT_USER_SETTINGS } from '../../types/settings';

describe('UserSettingsService durable learning goals', () => {
  it('maps saved learning goals and weekly targets from the database row', () => {
    const settings = userSettingsRowToSettings({
      user_id: 'user-1',
      language: 'en-US',
      theme: 'light',
      ai_voice_id: 'Joanna',
      live_feedback_enabled: true,
      mic_mode: 'voice_activity',
      barge_in: 'balanced',
      progress_report_frequency: 'weekly',
      font_size: 'default',
      has_seen_welcome: false,
      onboarding_status: null,
      onboarding_completed_at: null,
      onboarding_skipped_at: null,
      preferred_mode: null,
      mic_consent_version: null,
      notifications_enabled: false,
      reminder_time: '19:00',
      input_device_id: null,
      output_device_id: null,
      question_bank_test_version: null,
      include_english_simulation: null,
      learning_goal: 'Review the branches of government',
      weekly_graded_answer_target: 20,
      updated_at: '2026-11-03T00:00:00.000Z',
    });

    expect(settings).toMatchObject({
      learning_goal: 'Review the branches of government',
      weekly_graded_answer_target: 20,
    });
  });

  it('maps account-level Question Bank preferences from the database row', () => {
    const settings = userSettingsRowToSettings({
      user_id: 'user-1',
      language: 'en-US',
      theme: 'light',
      ai_voice_id: 'Joanna',
      live_feedback_enabled: true,
      mic_mode: 'voice_activity',
      barge_in: 'balanced',
      progress_report_frequency: 'weekly',
      font_size: 'default',
      has_seen_welcome: false,
      onboarding_status: null,
      onboarding_completed_at: null,
      onboarding_skipped_at: null,
      preferred_mode: null,
      mic_consent_version: null,
      notifications_enabled: false,
      reminder_time: '19:00',
      input_device_id: null,
      output_device_id: null,
      question_bank_test_version: '2008',
      include_english_simulation: true,
      learning_goal: null,
      weekly_graded_answer_target: null,
      updated_at: '2026-11-12T00:00:00.000Z',
    });

    expect(settings).toMatchObject({
      question_bank_test_version: '2008',
      include_english_simulation: true,
    });
  });

  it('persists Question Bank preferences in the settings upsert', async () => {
    const upsert = vi.fn().mockResolvedValue({ error: null });
    const supabase = {
      from: vi.fn(() => ({ upsert })),
    } as unknown as SupabaseClient;

    await expect(UserSettingsService.upsertSettings(supabase, 'user-1', {
      ...DEFAULT_USER_SETTINGS,
      question_bank_test_version: '2008',
      include_english_simulation: true,
    })).resolves.toBe(true);

    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: 'user-1',
        question_bank_test_version: '2008',
        include_english_simulation: true,
      }),
      { onConflict: 'user_id' },
    );
  });

  it('persists learning goals and an optional target in the settings upsert', async () => {
    const upsert = vi.fn().mockResolvedValue({ error: null });
    const supabase = {
      from: vi.fn(() => ({ upsert })),
    } as unknown as SupabaseClient;

    await expect(UserSettingsService.upsertSettings(supabase, 'user-1', {
      ...DEFAULT_USER_SETTINGS,
      learning_goal: 'Review the branches of government',
      weekly_graded_answer_target: 20,
    })).resolves.toBe(true);

    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: 'user-1',
        learning_goal: 'Review the branches of government',
        weekly_graded_answer_target: 20,
      }),
      { onConflict: 'user_id' },
    );
  });
});

describe('UserSettingsService learner profile mapping', () => {
  const profileRow = {
    user_id: 'user-1',
    language: 'en-US',
    theme: 'light',
    ai_voice_id: 'Joanna',
    live_feedback_enabled: true,
    mic_mode: 'voice_activity',
    barge_in: 'balanced',
    progress_report_frequency: 'weekly',
    font_size: 'default',
    has_seen_welcome: false,
    onboarding_status: null,
    onboarding_completed_at: null,
    onboarding_skipped_at: null,
    preferred_mode: null,
    mic_consent_version: null,
    notifications_enabled: false,
    reminder_time: '19:00',
    input_device_id: null,
    output_device_id: null,
    question_bank_test_version: null,
    include_english_simulation: null,
    learning_goal: null,
    weekly_graded_answer_target: null,
    updated_at: '2026-11-28T00:00:00.000Z',
  };

  it('maps learner profile answers and the questionnaire version from the database row', () => {
    const settings = userSettingsRowToSettings({
      ...profileRow,
      learning_motivation: 'pass_interview',
      interview_timeframe: 'one_to_three_months',
      self_rated_civics: 'some',
      spoken_english_level: 'conversational',
      n400_filing_window: 'not_filed',
      age_residency_exception: 'none',
      learning_profile_updated_at: '2026-11-28T10:00:00.000Z',
      learning_profile_version: 1,
    });

    expect(settings).toMatchObject({
      learning_motivation: 'pass_interview',
      interview_timeframe: 'one_to_three_months',
      self_rated_civics: 'some',
      spoken_english_level: 'conversational',
      n400_filing_window: 'not_filed',
      age_residency_exception: 'none',
      learning_profile_updated_at: '2026-11-28T10:00:00.000Z',
      learning_profile_version: 1,
    });
  });

  it('maps legacy rows without learner profile answers to null', () => {
    const settings = userSettingsRowToSettings(profileRow);

    expect(settings).toMatchObject({
      learning_motivation: null,
      interview_timeframe: null,
      self_rated_civics: null,
      spoken_english_level: null,
      n400_filing_window: null,
      age_residency_exception: null,
      learning_profile_updated_at: null,
      learning_profile_version: null,
    });
  });

  it('persists learner profile answers and the questionnaire version in the settings upsert', async () => {
    const upsert = vi.fn().mockResolvedValue({ error: null });
    const supabase = {
      from: vi.fn(() => ({ upsert })),
    } as unknown as SupabaseClient;

    await expect(UserSettingsService.upsertSettings(supabase, 'user-1', {
      ...DEFAULT_USER_SETTINGS,
      learning_motivation: 'learn_civics',
      interview_timeframe: 'awaiting_notice',
      self_rated_civics: 'most',
      spoken_english_level: 'slow_simple',
      n400_filing_window: 'unsure',
      age_residency_exception: 'special_65_20',
      learning_profile_updated_at: '2026-11-28T11:00:00.000Z',
      learning_profile_version: 1,
    })).resolves.toBe(true);

    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: 'user-1',
        learning_motivation: 'learn_civics',
        interview_timeframe: 'awaiting_notice',
        self_rated_civics: 'most',
        spoken_english_level: 'slow_simple',
        n400_filing_window: 'unsure',
        age_residency_exception: 'special_65_20',
        learning_profile_updated_at: '2026-11-28T11:00:00.000Z',
        learning_profile_version: 1,
      }),
      { onConflict: 'user_id' },
    );
  });
});

describe('UserSettingsService onboarding mapping', () => {
  const baseRow = {
    user_id: 'user-1',
    language: 'en-US',
    theme: 'light',
    ai_voice_id: 'Joanna',
    live_feedback_enabled: true,
    mic_mode: 'voice_activity',
    barge_in: 'balanced',
    progress_report_frequency: 'weekly',
    font_size: 'default',
    has_seen_welcome: false,
    onboarding_status: null,
    onboarding_completed_at: null,
    onboarding_skipped_at: null,
    preferred_mode: null,
    mic_consent_version: null,
    notifications_enabled: false,
    reminder_time: '19:00',
    input_device_id: null,
    output_device_id: null,
    question_bank_test_version: null,
    include_english_simulation: null,
    learning_goal: null,
    weekly_graded_answer_target: null,
    updated_at: '2026-11-23T00:00:00.000Z',
  };

  it('maps legacy has_seen_welcome=true rows to completed', () => {
    const settings = userSettingsRowToSettings({
      ...baseRow,
      has_seen_welcome: true,
    });

    expect(settings.onboarding_status).toBe('completed');
  });

  it('maps legacy has_seen_welcome=false rows to skipped so they are never re-prompted', () => {
    const settings = userSettingsRowToSettings({
      ...baseRow,
      has_seen_welcome: false,
    });

    expect(settings.onboarding_status).toBe('skipped');
  });

  it('preserves an explicit not_started status and its timestamps', () => {
    const settings = userSettingsRowToSettings({
      ...baseRow,
      onboarding_status: 'not_started',
      onboarding_completed_at: null,
      onboarding_skipped_at: null,
    });

    expect(settings.onboarding_status).toBe('not_started');
  });

  it('maps completed with preferred_mode and timestamp', () => {
    const settings = userSettingsRowToSettings({
      ...baseRow,
      has_seen_welcome: true,
      onboarding_status: 'completed',
      onboarding_completed_at: '2026-11-23T10:00:00.000Z',
      preferred_mode: 'study',
    });

    expect(settings).toMatchObject({
      onboarding_status: 'completed',
      onboarding_completed_at: '2026-11-23T10:00:00.000Z',
      preferred_mode: 'study',
    });
  });

  it('maps skipped with timestamp and a null preferred_mode', () => {
    const settings = userSettingsRowToSettings({
      ...baseRow,
      onboarding_status: 'skipped',
      onboarding_skipped_at: '2026-11-23T11:00:00.000Z',
    });

    expect(settings).toMatchObject({
      onboarding_status: 'skipped',
      onboarding_skipped_at: '2026-11-23T11:00:00.000Z',
      preferred_mode: null,
    });
  });

  it('upserts onboarding fields alongside has_seen_welcome', async () => {
    const upsert = vi.fn().mockResolvedValue({ error: null });
    const supabase = {
      from: vi.fn(() => ({ upsert })),
    } as unknown as SupabaseClient;

    await expect(UserSettingsService.upsertSettings(supabase, 'user-1', {
      ...DEFAULT_USER_SETTINGS,
      onboarding_status: 'completed',
      onboarding_completed_at: '2026-11-23T10:00:00.000Z',
      preferred_mode: 'practice',
      has_seen_welcome: true,
    })).resolves.toBe(true);

    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: 'user-1',
        onboarding_status: 'completed',
        onboarding_completed_at: '2026-11-23T10:00:00.000Z',
        preferred_mode: 'practice',
        has_seen_welcome: true,
      }),
      { onConflict: 'user_id' },
    );
  });
});
