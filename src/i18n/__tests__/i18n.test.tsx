import { render, screen, act, cleanup } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import i18n, {
  DEFAULT_LANGUAGE,
  SUPPORTED_LANGUAGE_CODES,
  normalizeAppLanguage,
  getLanguageDirection,
  applyLanguageDirection,
  resources,
} from '../index';
import { I18nProvider } from '../I18nProvider';
import { useTranslation } from 'react-i18next';
import { AuthContext } from '../../context/authContextTypes';
import type { AuthContextType } from '../../context/authContextTypes';

function TestSettingsConsumer() {
  const { t } = useTranslation('settings');
  return (
    <div>
      <h1 data-testid="settings-title">{t('title')}</h1>
      <p data-testid="appearance-title">{t('appearance.title')}</p>
    </div>
  );
}

function TestAccountConsumer() {
  const { t } = useTranslation('account');
  return (
    <div>
      <h1 data-testid="account-title">{t('title')}</h1>
      <span data-testid="profile-name-label">{t('profile.fullName')}</span>
    </div>
  );
}

function TestConversationConsumer() {
  const { t } = useTranslation('conversation');
  return (
    <div>
      <p data-testid="no-messages">{t('noMessages')}</p>
      <p data-testid="error-message">{t('systemError', { message: 'Buffer fault' })}</p>
    </div>
  );
}

describe('i18n configuration and utilities', () => {
  beforeEach(async () => {
    await i18n.changeLanguage(DEFAULT_LANGUAGE);
  });

  afterEach(async () => {
    cleanup();
    await i18n.changeLanguage(DEFAULT_LANGUAGE);
    document.documentElement.dir = 'ltr';
    document.documentElement.lang = DEFAULT_LANGUAGE;
  });

  it('normalizes languages accurately', () => {
    expect(normalizeAppLanguage('es-ES')).toBe('es-ES');
    expect(normalizeAppLanguage('fr-FR')).toBe('fr-FR');
    expect(normalizeAppLanguage('ar-SA')).toBe('ar-SA');
    expect(normalizeAppLanguage('en-US')).toBe('en-US');
    expect(normalizeAppLanguage('invalid-locale')).toBe(DEFAULT_LANGUAGE);
    expect(normalizeAppLanguage(null)).toBe(DEFAULT_LANGUAGE);
    expect(normalizeAppLanguage(undefined)).toBe(DEFAULT_LANGUAGE);
  });

  it('determines language direction correctly', () => {
    expect(getLanguageDirection('ar-SA')).toBe('ltr');
    expect(getLanguageDirection('en-US')).toBe('ltr');
    expect(getLanguageDirection('es-ES')).toBe('ltr');
    expect(getLanguageDirection('fr-FR')).toBe('ltr');
  });

  it('applies direction and lang to document element for Arabic', () => {
    applyLanguageDirection('ar-SA');
    expect(document.documentElement.dir).toBe('ltr');
    expect(document.documentElement.lang).toBe('ar-SA');

    applyLanguageDirection('en-US');
    expect(document.documentElement.dir).toBe('ltr');
    expect(document.documentElement.lang).toBe('en-US');
  });

  it('has translation resources defined for all supported locales and namespaces', () => {
    for (const code of SUPPORTED_LANGUAGE_CODES) {
      expect(resources[code]).toBeDefined();
      expect(resources[code].common).toBeDefined();
      expect(resources[code].settings).toBeDefined();
      expect(resources[code].account).toBeDefined();
      expect(resources[code].conversation).toBeDefined();
    }
  });

  it('provides matching workspace translation keys for every supported locale', () => {
    const flattenKeys = (value: unknown, prefix = ''): string[] => {
      if (typeof value !== 'object' || value === null) return [prefix];
      return Object.entries(value).flatMap(([key, child]) =>
        flattenKeys(child, prefix ? `${prefix}.${key}` : key)
      );
    };
    const englishKeys = flattenKeys(resources['en-US'].conversation.workspace).sort();

    for (const code of SUPPORTED_LANGUAGE_CODES) {
      expect(flattenKeys(resources[code].conversation.workspace).sort()).toEqual(englishKeys);
    }

    expect(i18n.t('workspace.center.title', { ns: 'conversation', lng: 'es-ES' })).toBe('Entrevista de naturalización');
    expect(i18n.t('workspace.right.title', { ns: 'conversation', lng: 'fr-FR' })).toBe('Contrôles');
    expect(i18n.t('workspace.left.title', { ns: 'conversation', lng: 'ar-SA' })).toBe('المكتبة');
  });

  it('uses the approved one-line workspace labels in every locale', () => {
    const expected = {
      'en-US': ['Library', 'Chat', 'Controls'],
      'es-ES': ['Biblioteca', 'Chat', 'Controles'],
      'fr-FR': ['Bibliothèque', 'Chat', 'Commandes'],
      'ar-SA': ['المكتبة', 'الدردشة', 'التحكم'],
    } as const;

    for (const [lng, [resources, interview, controls]] of Object.entries(expected)) {
      expect(i18n.t('workspace.mobile.resources', { ns: 'conversation', lng })).toBe(resources);
      expect(i18n.t('workspace.mobile.interview', { ns: 'conversation', lng })).toBe(interview);
      expect(i18n.t('workspace.mobile.controls', { ns: 'conversation', lng })).toBe(controls);
    }
  });

  it('renders settings namespace translations and responds to language changes', async () => {
    const { rerender } = render(
      <I18nProvider>
        <TestSettingsConsumer />
      </I18nProvider>
    );

    expect(screen.getByTestId('settings-title').textContent).toBe('Application Settings');
    expect(screen.getByTestId('appearance-title').textContent).toBe('Appearance');

    await act(async () => {
      await i18n.changeLanguage('es-ES');
    });

    rerender(
      <I18nProvider>
        <TestSettingsConsumer />
      </I18nProvider>
    );

    expect(screen.getByTestId('settings-title').textContent).toBe('Configuración de la aplicación');
    expect(screen.getByTestId('appearance-title').textContent).toBe('Apariencia');

    await act(async () => {
      await i18n.changeLanguage('ar-SA');
    });

    rerender(
      <I18nProvider>
        <TestSettingsConsumer />
      </I18nProvider>
    );

    expect(screen.getByTestId('settings-title').textContent).toBe('إعدادات التطبيق');
    expect(screen.getByTestId('appearance-title').textContent).toBe('المظهر');
    expect(document.documentElement.dir).toBe('ltr');
  });

  it('renders account namespace translations', () => {
    render(
      <I18nProvider>
        <TestAccountConsumer />
      </I18nProvider>
    );

    expect(screen.getByTestId('account-title').textContent).toBe('Account Settings');
    expect(screen.getByTestId('profile-name-label').textContent).toBe('Full Name');
  });

  it('renders conversation namespace with interpolated parameters', () => {
    render(
      <I18nProvider>
        <TestConversationConsumer />
      </I18nProvider>
    );

    expect(screen.getByTestId('no-messages').textContent).toContain('No conversational messages');
    expect(screen.getByTestId('error-message').textContent).toBe('System Intercept Exception: Buffer fault');
  });

  it('syncs persisted userSettings.language from AuthContext into i18next runtime', async () => {
    const mockAuthContext: AuthContextType = {
      session: null,
      user: null,
      profile: null,
      loading: false,
      initializationError: null,
      sessionReplacementPending: false,
      sessionReplacementError: null,
      retryInitialization: vi.fn(),
      logoutReplacedSession: vi.fn().mockResolvedValue(undefined),
      userSettings: {
        language: 'fr-FR',
        theme: 'light',
        ai_voice_id: 'Celine',
        live_feedback_enabled: true,
        mic_mode: 'voice_activity',
        barge_in: 'balanced',
        progress_report_frequency: 'weekly',
        font_size: 'default',
      },
      login: vi.fn(),
      signUp: vi.fn(),
      logout: vi.fn(),
      updateProfile: vi.fn(),
      updatePassword: vi.fn(),
      updateUserSettings: vi.fn(),
      updateUserLanguage: vi.fn(),
    };

    render(
      <AuthContext.Provider value={mockAuthContext}>
        <I18nProvider>
          <TestSettingsConsumer />
        </I18nProvider>
      </AuthContext.Provider>
    );

    expect(screen.getByTestId('settings-title').textContent).toBe("Paramètres de l'application");
    expect(screen.getByTestId('appearance-title').textContent).toBe('Apparence');
    expect(document.documentElement.lang).toBe('fr-FR');
  });

  it('keeps migrated component, hook, and service copy in every conversation locale', () => {
    const conversationKeys = [
      'loading.title',
      'loading.hint',
      'chatInput.formLabel',
      'chatInput.placeholder',
      'chatInput.disabledPlaceholder',
      'chatInput.ariaLabel',
      'chatInput.disabledAriaLabel',
      'hub.getFeedback',
      'hub.startSession',
      'hub.stopSession',
      'hub.ready',
      'hub.listening',
      'hub.processing',
      'hub.speaking',
      'hub.error',
      'hub.unknownError',
      'focusAreas.remove',
      'micErrors.permissionTimeout',
      'micErrors.setupTimeout',
      'micErrors.blocked',
      'micErrors.notFound',
      'micErrors.busy',
      'micErrors.device',
      'micErrors.startFailed',
      'micErrors.acquisition',
      'systemTurns.runtimeInitializing',
      'systemTurns.playbackRestricted',
      'systemTurns.syncFailed',
      'workspace.transcript.titlePractice',
      'workspace.transcript.titleStudy',
      'workspace.transcript.titleNeutral',
      'workspace.transcript.practiceCoach',
      'workspace.transcript.studyCoach',
      'workspace.transcript.system',
      'workspace.transcript.report',
      'workspace.transcript.reportAvailable',
      'workspace.transcript.dateRange',
      'workspace.transcript.partialHistory',
      'workspace.voice.consentSaveFailed',
      'workspace.voice.initFailed',
    ];

    for (const code of SUPPORTED_LANGUAGE_CODES) {
      for (const key of conversationKeys) {
        const translated = i18n.t(key, { ns: 'conversation', lng: code });
        expect(translated, `${code} is missing conversation.${key}`).not.toBe(key);
        expect(translated.trim().length, `${code} has empty conversation.${key}`).toBeGreaterThan(0);
      }
    }

    for (const code of SUPPORTED_LANGUAGE_CODES) {
      const sentences = i18n.t('voicePreview.sentences', {
        ns: 'conversation',
        lng: code,
        returnObjects: true,
      });
      expect(Array.isArray(sentences)).toBe(true);
      expect((sentences as unknown[]).length).toBe(5);
    }
  });

  it('has the same key tree in every namespace for every locale (E-5 parity)', () => {
    const flattenKeys = (value: unknown, prefix = ''): string[] => {
      if (typeof value !== 'object' || value === null) return [prefix];
      return Object.entries(value).flatMap(([key, child]) =>
        flattenKeys(child, prefix ? `${prefix}.${key}` : key)
      );
    };

    const english = resources['en-US'] as unknown as Record<string, unknown>;
    const namespaces = Object.keys(english);
    expect(namespaces.length).toBeGreaterThan(0);

    for (const code of SUPPORTED_LANGUAGE_CODES) {
      const locale = resources[code] as unknown as Record<string, unknown>;
      expect(Object.keys(locale).sort(), `${code} namespace list`).toEqual(namespaces.sort());
      for (const ns of namespaces) {
        const englishKeys = flattenKeys(english[ns]).sort();
        const localeKeys = flattenKeys(locale[ns]).sort();
        expect(localeKeys, `${code} namespace ${ns} key parity`).toEqual(englishKeys);
      }
    }
  });

  it('keeps the U.S. state and session time zone copy in every common locale', () => {
    const commonKeys = [
      'account.profile.locationState',
      'account.profile.locationRequired',
      'account.profile.sessionTimezone',
      'account.profile.sessionTimezoneHelp',
      'auth.locationState',
      'auth.selectState',
      'auth.sessionTimezoneDefault',
    ];

    for (const code of SUPPORTED_LANGUAGE_CODES) {
      for (const key of commonKeys) {
        const translated = i18n.t(key, { ns: 'common', lng: code });
        expect(translated, `${code} is missing common.${key}`).not.toBe(key);
        expect(translated.trim().length, `${code} has empty common.${key}`).toBeGreaterThan(0);
      }
    }
  });

  it('keeps error-boundary and password copy in every common locale', () => {
    const commonKeys = [
      'errorBoundary.title',
      'errorBoundary.description',
      'errorBoundary.details',
      'errorBoundary.retry',
      'password.feedbackLabel',
      'password.rules.minLength',
      'password.rules.lowercase',
      'password.rules.uppercase',
      'password.rules.number',
      'password.rules.symbol',
      'password.strength.weak',
      'password.strength.fair',
      'password.strength.moderate',
      'password.strength.strong',
      'password.strength.veryStrong',
      'auth.termsAgreement',
      'auth.serviceUnavailable',
      'auth.deviceVerificationFailed',
      'auth.sessionVerificationFailed',
      'auth.signOutFailed',
      'app.logoAlt',
      'app.networkError',
    ];

    for (const code of SUPPORTED_LANGUAGE_CODES) {
      for (const key of commonKeys) {
        const translated = i18n.t(key, { ns: 'common', lng: code });
        expect(translated, `${code} is missing common.${key}`).not.toBe(key);
        expect(translated.trim().length, `${code} has empty common.${key}`).toBeGreaterThan(0);
      }
    }
  });
});
