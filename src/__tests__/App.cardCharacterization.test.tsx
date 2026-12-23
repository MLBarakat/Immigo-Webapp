import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { useConversation } from '../hooks/useConversation';

const mocks = vi.hoisted(() => ({
  authValue: null as unknown,
  manager: null as unknown,
  isDesktop: true,
  getReview: vi.fn(),
  getReviewDecision: vi.fn(),
  hasProceeded: vi.fn(),
  recordDecision: vi.fn(),
  recordRecommendationEvent: vi.fn(),
  updateUserSettings: vi.fn(),
  changeMode: vi.fn(),
  startStandardInterview: vi.fn(),
  startSession: vi.fn(),
  translate: (key: string) => key,
}));

vi.mock('aws-amplify', () => ({ Amplify: { configure: vi.fn() } }));
vi.mock('../supabaseClient', () => ({
  getSupabaseClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: null, error: null }),
        }),
      }),
    }),
  }),
}));
vi.mock('../services/liveProgressService', () => ({
  fetchProgressReports: vi.fn().mockResolvedValue({ reports: [], nextCursor: null }),
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: mocks.translate,
    i18n: { language: 'en-US', changeLanguage: vi.fn() },
  }),
}));
vi.mock('../context/AuthContext', async () => {
  const ReactModule = await import('react');
  return {
    AuthProvider: ({ children }: { children: React.ReactNode }) =>
      ReactModule.createElement(ReactModule.Fragment, null, children),
  };
});
vi.mock('../context/ConversationContext', async () => {
  const ReactModule = await import('react');
  return {
    ConversationProvider: ({ children }: { children: React.ReactNode }) =>
      ReactModule.createElement(ReactModule.Fragment, null, children),
  };
});
vi.mock('../context/TranscriptionContext', async () => {
  const ReactModule = await import('react');
  return {
    TranscriptionProvider: ({ children }: { children: React.ReactNode }) =>
      ReactModule.createElement(ReactModule.Fragment, null, children),
  };
});
vi.mock('../i18n/I18nProvider', async () => {
  const ReactModule = await import('react');
  return {
    I18nProvider: ({ children }: { children: React.ReactNode }) =>
      ReactModule.createElement(ReactModule.Fragment, null, children),
  };
});
vi.mock('../hooks/useAuth', () => ({ useAuth: () => mocks.authValue }));
vi.mock('../hooks/useConversation', () => ({ useConversation: () => mocks.manager }));
vi.mock('../hooks/useMediaQuery', () => ({ default: () => mocks.isDesktop }));
vi.mock('../hooks/useFocusTrap', () => ({ useFocusTrap: () => null }));
vi.mock('../hooks/useNotifications', () => ({
  useNotifications: () => ({
    notifications: [],
    unreadCount: 0,
    addNotification: vi.fn(),
    markRead: vi.fn(),
    markAllRead: vi.fn(),
    clearAll: vi.fn(),
  }),
}));
vi.mock('../hooks/useVoicePreview', () => ({ useVoicePreview: () => vi.fn() }));
vi.mock('../services/apiClient', () => ({
  ApiClient: class {
    getMockExamFeedback = mocks.getReview;
  },
}));
vi.mock('../services/mockExamService', () => ({
  MockExamService: {
    getReviewDecision: mocks.getReviewDecision,
    hasUserProceededAfterExam: mocks.hasProceeded,
    recordReviewDecision: mocks.recordDecision,
    recordRecommendationEventForDecision: mocks.recordRecommendationEvent,
  },
}));
vi.mock('../utils/audioUtils', () => ({
  setPreferredInputDeviceId: vi.fn(),
  setPreferredOutputDeviceId: vi.fn(),
}));
vi.mock('../components/CenterPanel', async () => {
  const ReactModule = await import('react');
  return {
    CenterPanel: ({
      onOpenExamReview,
      stageCard,
    }: {
      onOpenExamReview: (examId: string) => void;
      stageCard?: React.ReactNode;
    }) => ReactModule.createElement(
      'div',
      null,
      ReactModule.createElement(
        'button',
        { type: 'button', onClick: () => onOpenExamReview('exam-1') },
        'open exam report',
      ),
      stageCard,
    ),
  };
});
vi.mock('../components/Header', () => ({ Header: () => null }));
vi.mock('../components/Footer', () => ({ Footer: () => null }));
vi.mock('../components/WelcomeModal', () => ({ WelcomeModal: () => null }));
vi.mock('../components/ApplicationSettingsModal', () => ({ ApplicationSettingsModal: () => null }));
vi.mock('../components/AccountSettingsPage', () => ({ AccountSettingsPage: () => null }));
vi.mock('../components/MobileMenuOverlay', () => ({ MobileMenuOverlay: () => null }));
vi.mock('../components/SubscriptionModal', () => ({ SubscriptionModal: () => null }));
vi.mock('../components/HelpSupportModal', () => ({ HelpSupportModal: () => null }));
vi.mock('../components/InviteFriendsModal', () => ({ InviteFriendsModal: () => null }));
vi.mock('../components/NotificationsPanel', () => ({ NotificationsPanel: () => null }));
vi.mock('../components/LeftPanel', () => ({ LeftPanel: () => null }));
vi.mock('../components/RightPanel', async () => {
  const ReactModule = await import('react');
  return {
    RightPanel: ({ onBeginMode }: { onBeginMode?: (mode: 'standard' | 'practice' | 'study') => void }) =>
      ReactModule.createElement(
        'div',
        null,
        (['standard', 'practice', 'study'] as const).map(mode =>
          ReactModule.createElement(
            'button',
            { key: mode, type: 'button', onClick: () => onBeginMode?.(mode) },
            `begin ${mode}`,
          )),
      ),
  };
});
vi.mock('../components/AuthPage', () => ({ AuthPage: () => null }));

const review = {
  report: 'Interview review',
  feedback: {
    summary: 'A concise review.',
    strengths: [],
    suggestions: [],
    recommendedMode: 'practice',
    recommendationReason: null,
    recommendedChoice: 'practice',
  },
  scorecard: {
    testVersion: '2020',
    civics: { correct: 8, incorrect: 2, total: 10, accuracyPercent: 80, passAt: 12, thresholdReached: false },
    english: { included: false, readingOutcome: 'not_required', writingOutcome: 'not_required' },
  },
  questionOutcomes: [],
  suggestedFocus: [],
};

function makeManager() {
  const manager: ReturnType<typeof useConversation> = {
    applyRecommendedAction: vi.fn(),
    appStatus: 'idle',
    assistantMessageId: null,
    beginOnboardingHandoff: vi.fn(),
    changeMode: mocks.changeMode,
    chooseWelcomeAction: vi.fn(),
    clearConversation: vi.fn(),
    clearError: vi.fn(),
    clearMicError: vi.fn(),
    clearTransitionError: vi.fn(),
    conversationHistory: [],
    currentLanguageCode: 'en-US',
    currentItemId: null,
    currentState: 'IDLE',
    dailySessionSettings: null,
    dismissRecommendedAction: vi.fn(),
    downloadTranscript: vi.fn(),
    englishStage: null,
    handleEnglishAction: vi.fn(),
    endSession: vi.fn(),
    ensureVoiceInitialized: vi.fn(async () => true),
    errorMessage: null,
    finalTranscript: '',
    flushPendingTransition: vi.fn(),
    focusOnboarding: null,
    hasMoreHistory: false,
    hasUnfinishedStandardInterview: false,
    interimTranscript: '',
    initError: null,
    isInitializing: false,
    isAudioRetryPending: false,
    isCheckingStandardInterview: false,
    isGeneratingProgressReport: false,
    isModelLoading: false,
    isSessionActive: false,
    isTranscribing: false,
    isVadReady: true,
    isVoiceSessionActive: false,
    appendSystemLine: vi.fn(),
    modeReadyPending: false,
    liveStats: null,
    loadOlderMessages: vi.fn(),
    micError: null,
    oldestMessageCursor: null,
    openFocusEditor: vi.fn(),
    prepareVoiceCapture: vi.fn(),
    postExamId: null,
    recommendationEngineMode: 'off',
    recommendationPanel: null,
    isRecommendationLoading: false,
    refreshRecommendationPlan: vi.fn(),
    refreshStandardInterviewLookup: vi.fn(),
    releasePreparedVoiceCapture: vi.fn(),
    sendTextMessage: vi.fn(),
    sessionId: null,
    sessionTime: 0,
    setMockExamAction: vi.fn(),
    standardInterviewElapsedSeconds: 0,
    standardInterviewLookupFailed: false,
    startSession: mocks.startSession,
    startStandardInterview: mocks.startStandardInterview,
    startVoiceMode: vi.fn(),
    stopVoiceMode: vi.fn(),
    submitFocusOnboarding: vi.fn(),
    transcript: '',
    transitionError: null,
    confirmModeFocus: vi.fn(),
    confirmReady: vi.fn(),
    unfinishedStandardInterview: null,
    dailyPlanResponse: null,
    recordRecommendationEvent: vi.fn().mockResolvedValue(undefined),
    isOnboardingHandoffPending: false,
    isHistoryHydrated: true,
  };
  return manager;
}

function setupApp() {
  mocks.isDesktop = true;
  mocks.authValue = {
    user: { id: 'user-1', email: 'learner@example.test' },
    profile: null,
    session: { access_token: 'test-access-token' },
    loading: false,
    initializationError: null,
    retryInitialization: vi.fn(),
    sessionReplacementPending: false,
    sessionReplacementError: null,
    logoutReplacedSession: vi.fn(),
    logout: vi.fn(),
    userSettings: {
      language: 'en-US',
      theme: 'light',
      onboarding_status: 'completed',
      account_timezone: 'UTC',
      barge_in: false,
      learning_profile_version: 1,
      question_bank_test_version: '2020',
      include_english_simulation: false,
      ai_voice_id: 'en-US-JoannaNeural',
      learning_goal: null,
      weekly_graded_answer_target: null,
      preferred_mode: 'standard',
    },
    updateUserSettings: mocks.updateUserSettings,
    updateUserLanguage: vi.fn(),
  };
  const manager = makeManager();
  mocks.manager = manager;
  const view = render(<App />);
  return { manager, rerender: view.rerender };
}

beforeEach(() => {
  mocks.getReview.mockResolvedValue(review);
  mocks.getReviewDecision.mockResolvedValue(null);
  mocks.hasProceeded.mockResolvedValue(true);
  mocks.recordDecision.mockResolvedValue({
    wasCreated: true,
    decision: { choice: 'finish_for_now', note: null, decidedAt: '2026-12-01T00:00:00Z' },
  });
  mocks.recordRecommendationEvent.mockResolvedValue(undefined);
  mocks.updateUserSettings.mockResolvedValue(undefined);
  mocks.changeMode.mockResolvedValue(true);
  mocks.startStandardInterview.mockResolvedValue(true);
  mocks.startSession.mockResolvedValue(true);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.clear();
});

describe('App interview-report integration', () => {
  it('never opens the Interview Report by itself after an interview completes', async () => {
    const { manager, rerender } = setupApp();
    manager.appStatus = 'speaking';
    manager.postExamId = 'exam-1';
    rerender(<App />);
    manager.appStatus = 'idle';
    rerender(<App />);

    // The learner opens the report from the link on the last feedback bubble.
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(screen.queryByTestId('interview-report-card')).toBeNull();
    expect(mocks.getReview).not.toHaveBeenCalled();
  });
});

describe('App Begin (Learning Modes)', () => {
  it('starts a new Standard Interview when Begin is chosen and nothing is running', async () => {
    setupApp();
    fireEvent.click(screen.getByRole('button', { name: 'begin standard' }));
    await vi.waitFor(() => expect(mocks.startStandardInterview).toHaveBeenCalledTimes(1));
    expect(mocks.startStandardInterview.mock.calls[0][0]).toBe('new');
  });

  it('starts Practice and Study through the existing mode-change path', async () => {
    const { manager } = setupApp();
    manager.sessionId = 'session-1';
    for (const mode of ['practice', 'study'] as const) {
      mocks.changeMode.mockClear();
      fireEvent.click(screen.getByRole('button', { name: `begin ${mode}` }));
      await vi.waitFor(() => expect(mocks.changeMode).toHaveBeenCalledWith(mode));
    }
    expect(mocks.startStandardInterview).not.toHaveBeenCalled();
  });
});
