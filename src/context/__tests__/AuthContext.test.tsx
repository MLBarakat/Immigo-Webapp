import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Session } from '@supabase/supabase-js';
import { AuthProvider } from '../AuthContext';
import { useAuth } from '../../hooks/useAuth';

const { getSupabaseClientMock, loggerMock } = vi.hoisted(() => ({
  getSupabaseClientMock: vi.fn(),
  loggerMock: {
    error: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    debug: vi.fn(),
  },
}));

vi.mock('../../supabaseClient', () => ({
  getSupabaseClient: getSupabaseClientMock,
}));

vi.mock('../../../analytics', () => ({
  analytics: {
    track: vi.fn(),
  },
}));

vi.mock('../../../logger', () => ({
  logger: loggerMock,
}));

function createSession(userId: string): Session {
  return {
    access_token: `token-${userId}`,
    refresh_token: `refresh-${userId}`,
    expires_in: 3600,
    expires_at: 9999999999,
    token_type: 'bearer',
    user: { id: userId } as Session['user'],
  };
}

function createSupabaseMock(initialSession: Session | null = null) {
  const authStateHandlers: Array<(event: string, session: Session | null) => void> = [];
  const realtimeHandlers: Array<{
    filter: { event: string; schema: string; table: string; filter: string };
    callback: (payload: { eventType: string; new: Record<string, unknown> }) => void;
  }> = [];
  const channel = {
    on: vi.fn((
      _type: string,
      filter: { event: string; schema: string; table: string; filter: string },
      callback: (payload: { eventType: string; new: Record<string, unknown> }) => void,
    ) => {
      realtimeHandlers.push({ filter, callback });
      return channel;
    }),
    subscribe: vi.fn((callback?: (status: string) => void) => {
      callback?.('SUBSCRIBED');
      return channel;
    }),
  };
  let activeSessionRow: { user_id: string; device_id: string; updated_at?: string } | null = null;
  const activeSessionQuery = {
    upsert: vi.fn(async (row: { user_id: string; device_id: string; updated_at?: string }) => {
      activeSessionRow = row;
      return { error: null };
    }),
    select: vi.fn(() => activeSessionQuery),
    eq: vi.fn(() => activeSessionQuery),
    maybeSingle: vi.fn(async () => ({ data: activeSessionRow, error: null })),
  };
  const client = {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: initialSession }, error: null }),
      onAuthStateChange: vi.fn((handler: (event: string, session: Session | null) => void) => {
        authStateHandlers.push(handler);
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      }),
      signInWithPassword: vi.fn(),
      signUp: vi.fn(),
      signOut: vi.fn().mockResolvedValue({ error: null }),
      updateUser: vi.fn(),
    },
    from: vi.fn((table: string): unknown => table === 'active_user_sessions' ? activeSessionQuery : undefined),
    channel: vi.fn(() => channel),
    removeChannel: vi.fn().mockResolvedValue('ok'),
  };

  return { client, authStateHandlers, realtimeHandlers, activeSessionQuery };
}

function wrapper({ children }: { children: ReactNode }): JSX.Element {
  return <AuthProvider>{children}</AuthProvider>;
}

afterEach(() => {
  vi.clearAllMocks();
});

describe('AuthProvider', () => {
  it('exposes a retryable initialization error when Supabase setup fails', async () => {
    const supabase = createSupabaseMock();
    getSupabaseClientMock
      .mockRejectedValueOnce(new Error('missing configuration'))
      .mockResolvedValueOnce(supabase.client);

    const { result } = renderHook(() => useAuth(), { wrapper });

    await waitFor(() => expect(result.current.initializationError).toBeTruthy());
    expect(result.current.loading).toBe(false);

    act(() => result.current.retryInitialization());

    await waitFor(() => expect(getSupabaseClientMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.initializationError).toBe(null));
  });

  it('keeps the newest profile when an older profile request resolves later', async () => {
    const sessionA = createSession('user-a');
    const sessionB = createSession('user-b');
    const profileA = { id: 'user-a', full_name: 'User A', language: 'en-US', created_at: '', updated_at: '' };
    const profileB = { id: 'user-b', full_name: 'User B', language: 'en-US', created_at: '', updated_at: '' };
    let resolveProfileA: ((value: { data: typeof profileA; error: null }) => void) | undefined;
    let resolveProfileB: ((value: { data: typeof profileB; error: null }) => void) | undefined;
    const profilePromiseA = new Promise<{ data: typeof profileA; error: null }>((resolve) => { resolveProfileA = resolve; });
    const profilePromiseB = new Promise<{ data: typeof profileB; error: null }>((resolve) => { resolveProfileB = resolve; });
    const supabase = createSupabaseMock(sessionA);

    const settingsQuery = {
      select: () => ({
        eq: () => ({
          maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        }),
      }),
      upsert: vi.fn().mockResolvedValue({ error: null }),
    };
    supabase.client.from.mockImplementation((table: string) => {
      if (table === 'active_user_sessions') return supabase.activeSessionQuery;
      if (table === 'user_settings') return settingsQuery;
      const query = {
        select: () => query,
        eq: (_column: string, userId: string) => ({
          single: () => userId === 'user-a' ? profilePromiseA : profilePromiseB,
        }),
      };
      return query;
    });
    getSupabaseClientMock.mockResolvedValue(supabase.client);

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(supabase.client.auth.onAuthStateChange).toHaveBeenCalled());

    act(() => {
      supabase.client.auth.onAuthStateChange.mock.calls[0][0]('SIGNED_IN', sessionB);
    });
    resolveProfileB?.({ data: profileB, error: null });
    await waitFor(() => expect(result.current.profile?.id).toBe('user-b'));

    resolveProfileA?.({ data: profileA, error: null });
    await act(async () => { await profilePromiseA; });
    expect(result.current.profile?.id).toBe('user-b');
  });

  it('persists profile, password, and settings changes through Supabase', async () => {
    const session = createSession('user-a');
    const supabase = createSupabaseMock(session);
    const profile = { id: 'user-a', full_name: 'New Name', language: 'en-US', created_at: '', updated_at: '' };
    const profileQuery = {
      select: () => profileQuery,
      eq: () => profileQuery,
      single: vi.fn().mockResolvedValue({ data: profile, error: null }),
      update: vi.fn(() => profileQuery),
    };
    const settingsQuery = {
      select: () => ({
        eq: () => ({
          maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        }),
      }),
      upsert: vi.fn().mockResolvedValue({ error: null }),
    };
    supabase.client.from.mockImplementation((table: string) => (
      table === 'active_user_sessions' ? supabase.activeSessionQuery
        : table === 'user_settings' ? settingsQuery
          : profileQuery
    ));
    supabase.client.auth.updateUser = vi.fn()
      .mockResolvedValueOnce({ error: null })
      .mockResolvedValueOnce({ data: { user: session.user }, error: null });
    getSupabaseClientMock.mockResolvedValue(supabase.client);

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.user?.id).toBe('user-a'));

    await act(async () => {
      await result.current.updateProfile('New Name');
      await result.current.updatePassword('new-password');
      await result.current.updateUserSettings({ font_size: 'large', mic_consent_version: '2026-08-26' });
    });

    expect(profileQuery.update).toHaveBeenCalledWith({ full_name: 'New Name' });
    expect(supabase.client.auth.updateUser).toHaveBeenNthCalledWith(1, { password: 'new-password' });
    expect(supabase.client.auth.updateUser).toHaveBeenNthCalledWith(2, {
      data: { settings: expect.objectContaining({ font_size: 'large', mic_consent_version: '2026-08-26' }) },
    });
  });

  it('rejects account-preference updates when the user_settings database write fails', async () => {
    const session = createSession('user-settings-failure');
    const supabase = createSupabaseMock(session);
    const profileQuery = {
      select: () => profileQuery,
      eq: () => profileQuery,
      single: vi.fn().mockResolvedValue({
        data: { id: 'user-settings-failure', full_name: 'Alex', language: 'en-US', created_at: '', updated_at: '' },
        error: null,
      }),
    };
    const settingsQuery = {
      select: () => ({
        eq: () => ({
          maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        }),
      }),
      upsert: vi.fn().mockResolvedValue({ error: new Error('Database unavailable') }),
    };
    supabase.client.from.mockImplementation((table: string) => (
      table === 'active_user_sessions' ? supabase.activeSessionQuery
        : table === 'user_settings' ? settingsQuery
          : profileQuery
    ));
    getSupabaseClientMock.mockResolvedValue(supabase.client);

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.user?.id).toBe('user-settings-failure'));

    let updateError: unknown;
    await act(async () => {
      try {
        await result.current.updateUserSettings(
          { question_bank_test_version: '2008' },
          { requireDatabase: true },
        );
      } catch (error) {
        updateError = error;
      }
    });

    expect(updateError).toBeInstanceOf(Error);
    expect(result.current.userSettings.question_bank_test_version).toBeNull();
    expect(supabase.client.auth.updateUser).not.toHaveBeenCalled();
  });

  it('applies settings and profile updates received from another active session', async () => {
    const session = createSession('user-a');
    const supabase = createSupabaseMock(session);
    const profile = { id: 'user-a', full_name: 'Old Name', language: 'en-US', created_at: '', updated_at: '' };
    const settingsRow = {
      user_id: 'user-a',
      language: 'en-US',
      theme: 'light',
      ai_voice_id: 'Joanna',
      live_feedback_enabled: true,
      mic_mode: 'voice_activity',
      barge_in: 'balanced',
      progress_report_frequency: 'weekly',
      font_size: 'default',
      has_seen_welcome: false,
      updated_at: '',
    };
    const profileQuery = {
      select: () => profileQuery,
      eq: () => profileQuery,
      single: vi.fn().mockResolvedValue({ data: profile, error: null }),
    };
    const settingsQuery = {
      select: () => ({
        eq: () => ({
          maybeSingle: vi.fn().mockResolvedValue({ data: settingsRow, error: null }),
        }),
      }),
      upsert: vi.fn().mockResolvedValue({ error: null }),
    };
    supabase.client.from.mockImplementation((table: string) => (
      table === 'active_user_sessions' ? supabase.activeSessionQuery
        : table === 'user_settings' ? settingsQuery
          : profileQuery
    ));
    getSupabaseClientMock.mockResolvedValue(supabase.client);

    const { result, unmount } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.profile?.full_name).toBe('Old Name'));
    await waitFor(() => expect(supabase.realtimeHandlers).toHaveLength(3));

    const settingsListener = supabase.realtimeHandlers.find(({ filter }) => filter.table === 'user_settings');
    const profileListener = supabase.realtimeHandlers.find(({ filter }) => filter.table === 'profiles');
    expect(settingsListener?.filter.filter).toBe('user_id=eq.user-a');
    expect(profileListener?.filter.filter).toBe('id=eq.user-a');

    act(() => {
      settingsListener?.callback({
        eventType: 'UPDATE',
        new: { ...settingsRow, theme: 'dark', font_size: 'large', language: 'fr-FR', mic_consent_version: '2026-08-26' },
      });

      profileListener?.callback({
        eventType: 'UPDATE',
        new: { ...profile, full_name: 'Updated Name', language: 'fr-FR' },
      });
    });

    expect(result.current.userSettings.theme).toBe('dark');
    expect(result.current.userSettings.font_size).toBe('large');
    expect(result.current.userSettings.language).toBe('fr-FR');
    expect(result.current.userSettings.mic_consent_version).toBe('2026-08-26');
    expect(result.current.profile?.full_name).toBe('Updated Name');

    unmount();
    expect(supabase.client.removeChannel).toHaveBeenCalled();
  });

  it('keeps the last known settings when the settings row is deleted with the account', async () => {
    const session = createSession('user-a');
    const supabase = createSupabaseMock(session);
    const profile = { id: 'user-a', full_name: 'Old Name', language: 'en-US', created_at: '', updated_at: '' };
    const settingsRow = {
      user_id: 'user-a',
      language: 'en-US',
      theme: 'light',
      ai_voice_id: 'Joanna',
      live_feedback_enabled: true,
      mic_mode: 'voice_activity',
      barge_in: 'balanced',
      progress_report_frequency: 'weekly',
      font_size: 'default',
      has_seen_welcome: true,
      onboarding_status: 'completed',
      updated_at: '',
    };
    const profileQuery = {
      select: () => profileQuery,
      eq: () => profileQuery,
      single: vi.fn().mockResolvedValue({ data: profile, error: null }),
    };
    const settingsQuery = {
      select: () => ({
        eq: () => ({
          maybeSingle: vi.fn().mockResolvedValue({ data: settingsRow, error: null }),
        }),
      }),
      upsert: vi.fn().mockResolvedValue({ error: null }),
    };
    supabase.client.from.mockImplementation((table: string) => (
      table === 'active_user_sessions' ? supabase.activeSessionQuery
        : table === 'user_settings' ? settingsQuery
          : profileQuery
    ));
    getSupabaseClientMock.mockResolvedValue(supabase.client);

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.userSettings.onboarding_status).toBe('completed'));
    await waitFor(() => expect(supabase.realtimeHandlers).toHaveLength(3));
    const settingsListener = supabase.realtimeHandlers.find(({ filter }) => filter.table === 'user_settings');

    // Deleting the account cascades to the settings row. Falling back to the
    // defaults would read as onboarding_status 'not_started' and bring the
    // Welcome Modal back for a learner who is about to be signed out.
    act(() => {
      settingsListener?.callback({ eventType: 'DELETE', new: {} });
    });

    expect(result.current.userSettings.onboarding_status).toBe('completed');
  });

  it('warns and signs out locally when another device claims the account', async () => {
    const session = createSession('user-a');
    const supabase = createSupabaseMock(session);
    const profileQuery = {
      select: () => profileQuery,
      eq: () => profileQuery,
      single: vi.fn().mockResolvedValue({ data: null, error: null }),
    };
    const settingsQuery = {
      select: () => ({
        eq: () => ({
          maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        }),
      }),
      upsert: vi.fn().mockResolvedValue({ error: null }),
    };
    supabase.client.from.mockImplementation((table: string) => {
      if (table === 'active_user_sessions') return supabase.activeSessionQuery;
      if (table === 'user_settings') return settingsQuery;
      return profileQuery;
    });
    getSupabaseClientMock.mockResolvedValue(supabase.client);

    const { result, unmount } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.user?.id).toBe('user-a'));
    await waitFor(() => expect(supabase.activeSessionQuery.upsert).toHaveBeenCalledOnce());
    const activeSessionListener = supabase.realtimeHandlers.find(({ filter }) => filter.table === 'active_user_sessions');

    act(() => {
      activeSessionListener?.callback({
        eventType: 'UPDATE',
        new: { user_id: 'user-a', device_id: 'another-device' },
      });
    });

    expect(result.current.sessionReplacementPending).toBe(true);
    await act(async () => {
      await result.current.logoutReplacedSession();
    });
    expect(supabase.client.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(result.current.sessionReplacementPending).toBe(false);
    unmount();
  });

  it('persists language changes to user_settings, profile, metadata, and context cache', async () => {
    const session = createSession('user-a');
    const supabase = createSupabaseMock(session);
    const profile = { id: 'user-a', full_name: 'User A', language: 'en-US', created_at: '', updated_at: '' };
    const settingsRow = {
      user_id: 'user-a',
      language: 'en-US',
      theme: 'light',
      ai_voice_id: 'Joanna',
      live_feedback_enabled: true,
      mic_mode: 'voice_activity',
      barge_in: 'balanced',
      progress_report_frequency: 'after_session',
      font_size: 'default',
      has_seen_welcome: false,
      updated_at: '',
    };
    const userSettingsUpsert = vi.fn().mockResolvedValue({ error: null });
    const profileUpdate = vi.fn();
    const profileEqAfterUpdate = vi.fn().mockResolvedValue({ error: null });
    const profileQuery = {
      select: () => profileQuery,
      eq: vi.fn((_column: string, _value: string) => profileQuery),
      single: vi.fn().mockResolvedValue({ data: profile, error: null }),
      update: profileUpdate,
    };
    profileQuery.eq.mockImplementation(() => profileQuery);
    profileUpdate.mockImplementation(() => ({ eq: profileEqAfterUpdate }));

    const userSettingsQuery = {
      select: () => ({
        eq: () => ({
          maybeSingle: vi.fn().mockResolvedValue({ data: settingsRow, error: null }),
        }),
      }),
      upsert: userSettingsUpsert,
    };

    supabase.client.from.mockImplementation((table: string) => (
      table === 'active_user_sessions' ? supabase.activeSessionQuery
        : table === 'user_settings' ? userSettingsQuery
          : profileQuery
    ));
    supabase.client.auth.updateUser = vi.fn().mockResolvedValue({ data: { user: session.user }, error: null });
    getSupabaseClientMock.mockResolvedValue(supabase.client);

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.user?.id).toBe('user-a'));
    await waitFor(() => expect(result.current.userSettings.language).toBe('en-US'));

    await act(async () => {
      await result.current.updateUserLanguage('es-ES');
    });

    expect(result.current.userSettings.language).toBe('es-ES');
    expect(userSettingsUpsert).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: 'user-a', language: 'es-ES' }),
      { onConflict: 'user_id' },
    );
    expect(profileUpdate).toHaveBeenCalledWith({ language: 'es-ES' });
    expect(supabase.client.auth.updateUser).toHaveBeenCalledWith({
      data: { settings: expect.objectContaining({ language: 'es-ES' }) },
    });
  });

  it('does not let a stale realtime echo undo a queued setting change (reminder switch + time)', async () => {
    const session = createSession('user-a');
    const supabase = createSupabaseMock(session);
    const profile = { id: 'user-a', full_name: 'User A', language: 'en-US', created_at: '', updated_at: '' };
    const settingsRow = {
      user_id: 'user-a', language: 'en-US', theme: 'light', ai_voice_id: 'Joanna',
      live_feedback_enabled: true, mic_mode: 'voice_activity', barge_in: 'balanced',
      progress_report_frequency: 'after_session', font_size: 'default', has_seen_welcome: false,
      account_timezone: 'UTC', location_state: 'CA', notifications_enabled: false, reminder_time: '19:00', updated_at: '',
    };
    const upsertPayloads: Array<Record<string, unknown>> = [];
    let releaseFirstWrite: (() => void) | undefined;
    const userSettingsUpsert = vi.fn((payload: Record<string, unknown>) => {
      upsertPayloads.push(payload);
      if (upsertPayloads.length === 1) {
        return new Promise((resolve) => { releaseFirstWrite = () => resolve({ error: null }); });
      }
      return Promise.resolve({ error: null });
    });
    const profileQuery = {
      select: () => profileQuery,
      eq: () => profileQuery,
      single: vi.fn().mockResolvedValue({ data: profile, error: null }),
    };
    const userSettingsQuery = {
      select: () => ({ eq: () => ({ maybeSingle: vi.fn().mockResolvedValue({ data: settingsRow, error: null }) }) }),
      upsert: userSettingsUpsert,
    };
    supabase.client.from.mockImplementation((table: string) => (
      table === 'active_user_sessions' ? supabase.activeSessionQuery
        : table === 'user_settings' ? userSettingsQuery
          : profileQuery
    ));
    supabase.client.auth.updateUser = vi.fn().mockResolvedValue({ data: { user: session.user }, error: null });
    getSupabaseClientMock.mockResolvedValue(supabase.client);

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.userSettings.reminder_time).toBe('19:00'));
    await waitFor(() => expect(supabase.realtimeHandlers.length).toBeGreaterThan(0));
    const listener = supabase.realtimeHandlers.find(({ filter }) => filter.table === 'user_settings');

    let first: Promise<void> | undefined;
    let second: Promise<void> | undefined;
    act(() => {
      first = result.current.updateUserSettings({ notifications_enabled: true });
      second = result.current.updateUserSettings({ reminder_time: '00:01' });
    });
    await waitFor(() => expect(userSettingsUpsert).toHaveBeenCalledTimes(1));

    // A late echo of the pre-toggle row arrives while both writes are pending.
    act(() => {
      listener?.callback({ eventType: 'UPDATE', new: { ...settingsRow } });
    });

    releaseFirstWrite?.();
    await act(async () => { await first; await second; });

    expect(upsertPayloads).toHaveLength(2);
    expect(upsertPayloads[1]).toMatchObject({ notifications_enabled: true, reminder_time: '00:01' });
    expect(result.current.userSettings.notifications_enabled).toBe(true);
    expect(result.current.userSettings.reminder_time).toBe('00:01');
  });

  it('serializes a language change behind an in-flight settings write so neither is lost', async () => {
    const session = createSession('user-a');
    const supabase = createSupabaseMock(session);
    const profile = { id: 'user-a', full_name: 'User A', language: 'en-US', created_at: '', updated_at: '' };
    const settingsRow = {
      user_id: 'user-a',
      language: 'en-US',
      theme: 'light',
      ai_voice_id: 'Joanna',
      live_feedback_enabled: true,
      mic_mode: 'voice_activity',
      barge_in: 'balanced',
      progress_report_frequency: 'after_session',
      font_size: 'default',
      has_seen_welcome: false,
      account_timezone: 'UTC',
      location_state: 'CA',
      updated_at: '',
    };
    const upsertPayloads: Array<Record<string, unknown>> = [];
    let releaseFontWrite: (() => void) | undefined;
    const userSettingsUpsert = vi.fn((payload: Record<string, unknown>) => {
      upsertPayloads.push(payload);
      if (upsertPayloads.length === 1) {
        return new Promise((resolve) => {
          releaseFontWrite = () => resolve({ error: null });
        });
      }
      return Promise.resolve({ error: null });
    });
    const profileEqAfterUpdate = vi.fn().mockResolvedValue({ error: null });
    const profileUpdate = vi.fn(() => ({ eq: profileEqAfterUpdate }));
    const profileQuery = {
      select: () => profileQuery,
      eq: () => profileQuery,
      single: vi.fn().mockResolvedValue({ data: profile, error: null }),
      update: profileUpdate,
    };
    const userSettingsQuery = {
      select: () => ({
        eq: () => ({
          maybeSingle: vi.fn().mockResolvedValue({ data: settingsRow, error: null }),
        }),
      }),
      upsert: userSettingsUpsert,
    };
    supabase.client.from.mockImplementation((table: string) => (
      table === 'active_user_sessions' ? supabase.activeSessionQuery
        : table === 'user_settings' ? userSettingsQuery
          : profileQuery
    ));
    supabase.client.auth.updateUser = vi.fn().mockResolvedValue({ data: { user: session.user }, error: null });
    getSupabaseClientMock.mockResolvedValue(supabase.client);

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.user?.id).toBe('user-a'));
    await waitFor(() => expect(result.current.userSettings.language).toBe('en-US'));

    let fontUpdate: Promise<void> | undefined;
    let languageUpdate: Promise<void> | undefined;
    act(() => {
      fontUpdate = result.current.updateUserSettings({ font_size: 'large' });
      languageUpdate = result.current.updateUserLanguage('es-ES');
    });

    // The language write must wait for the in-flight font write instead of
    // racing it with a stale settings snapshot.
    await waitFor(() => expect(userSettingsUpsert).toHaveBeenCalledTimes(1));
    expect(upsertPayloads).toHaveLength(1);
    expect(result.current.userSettings.language).toBe('es-ES');

    releaseFontWrite?.();
    await act(async () => {
      await fontUpdate;
      await languageUpdate;
    });

    expect(upsertPayloads).toHaveLength(2);
    expect(upsertPayloads[1]).toEqual(expect.objectContaining({
      language: 'es-ES',
      font_size: 'large',
    }));
    expect(result.current.userSettings.language).toBe('es-ES');
    expect(profileUpdate).toHaveBeenCalledWith({ language: 'es-ES' });
  });
});
