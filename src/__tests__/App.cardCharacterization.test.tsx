import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { useConversation } from '../hooks/useConversation';

const mocks = vi.hoisted(() => ({
  authValue: null as unknown,
  manager: null as unknown,
  isDesktop: true,
  useAuth: vi.fn(),
  getReview: vi.fn(),
  getReviewDecision: vi.fn(),
  hasProceeded: vi.fn(),
  recordDecision: vi.fn(),
  recordRecommendationEvent: vi.fn(),
  updateUserSettings: vi.fn(),
  changeMode: vi.fn(),
  startStandardInterview: vi.fn(),
  startSession: vi.fn(),
}));

vi.mock('aws-amplify', () => ({ Amplify: { configure: vi.fn() } }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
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
    CenterPanel: ({ onOpenExamReview }: { onOpenExamReview: (examId: string) => void }) =>
      ReactModule.createElement(
        'button',
        { type: 'button', onClick: () => onOpenExamReview('exam-1') },
        'open exam report',
      ),
  };
});
vi.mock('../components/FeedbackModal', async () => {
  const ReactModule = await import('react');
  return {
    FeedbackModal: (props: {
      isOpen: boolean;
      showNextStep: boolean;
      decisionError: string | null;
      onSaveDecision: (choice: string, note: string | null) => Promise<unknown>;
      onContinueDecision: (decision: { choice: string; note: string | null; decidedAt: string }) => Promise<boolean>;
    }) => props.isOpen
      ? ReactModule.createElement('section', null,
        ReactModule.createElement('span', { 'data-testid': 'next-step-visible' }, String(props.showNextStep)),
        ReactModule.createElement('span', { 'data-testid': 'decision-error' }, props.decisionError ?? ''),
        ReactModule.createElement('button', {
          type: 'button',
          'data-testid': 'save-finish',
          onClick: () => { void props.onSaveDecision('finish_for_now', null); },
        }, 'save finish'),
        ReactModule.createElement('button', {
          type: 'button',
          'data-testid': 'continue-practice',
          onClick: () => { void props.onContinueDecision({ choice: 'practice', note: 'Symbols', decidedAt: '2026-12-01T00:00:00Z' }); },
        }, 'continue practice'),
        ReactModule.createElement('button', {
          type: 'button',
          'data-testid': 'continue-study',
          onClick: () => { void props.onContinueDecision({ choice: 'study', note: 'Symbols', decidedAt: '2026-12-01T00:00:00Z' }); },
        }, 'continue study'),
        ReactModule.createElement('button', {
          type: 'button',
          'data-testid': 'continue-new-interview',
          onClick: () => { void props.onContinueDecision({ choice: 'new_interview', note: null, decidedAt: '2026-12-01T00:00:00Z' }); },
        }, 'continue new interview'),
        ReactModule.createElement('button', {
          type: 'button',
          'data-testid': 'continue-finish',
          onClick: () => { void props.onContinueDecision({ choice: 'finish_for_now', note: null, decidedAt: '2026-12-01T00:00:00Z' }); },
        }, 'continue finish'),
        ReactModule.createElement('button', {
          type: 'button',
          'data-testid': 'continue-review',
          onClick: () => { void props.onContinueDecision({ choice: 'review_answers', note: null, decidedAt: '2026-12-01T00:00:00Z' }); },
        }, 'continue review'),
      )
      : null,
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
vi.mock('../components/RightPanel', () => ({ RightPanel: () => null }));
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
    english: { included: false, readingPassed: null, writingPassed: null },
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
    liveStats: null,
    loadOlderMessages: vi.fn(),
    micError: null,
    oldestMessageCursor: null,
    openFocusEditor: vi.fn(),
    prepareVoiceCapture: vi.fn(),
    postExamId: null,
    recommendationEngineMode: 'off',
    recommendationPanel: null,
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
  };
  return manager;
}

function setupApp(isDesktop = true) {
  mocks.isDesktop = isDesktop;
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
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'open exam report' }));
  return manager;
}

beforeEach(() => {
  mocks.isDesktop = true;
  mocks.useAuth.mockImplementation(() => mocks.authValue);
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
});

describe('App interview-report characterization', () => {
  it('uses the cached report, decision, and proceeded state when the marker is opened again', async () => {
    setupApp();
    await waitFor(() => expect(mocks.getReview).toHaveBeenCalledOnce());
    expect(screen.getByTestId('next-step-visible').textContent).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: 'open exam report' }));

    expect(mocks.getReview).toHaveBeenCalledOnce();
    expect(mocks.getReviewDecision).toHaveBeenCalledOnce();
    expect(mocks.hasProceeded).toHaveBeenCalledOnce();
  });

  it('keeps the next-step choices available when the learner has not proceeded', async () => {
    mocks.hasProceeded.mockResolvedValue(false);
    setupApp();
    await waitFor(() => expect(mocks.getReview).toHaveBeenCalledOnce());

    expect(screen.getByTestId('next-step-visible').textContent).toBe('true');
  });

  it('short-circuits from a cached saved decision without checking proceeded state', async () => {
    mocks.getReviewDecision.mockResolvedValue({
      choice: 'study',
      note: 'Symbols',
      decidedAt: '2026-12-01T00:00:00Z',
    });
    setupApp();
    await waitFor(() => expect(mocks.getReview).toHaveBeenCalledOnce());
    expect(mocks.getReviewDecision).toHaveBeenCalledOnce();
    expect(mocks.hasProceeded).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole('button', { name: 'open exam report' }));

    expect(mocks.getReview).toHaveBeenCalledOnce();
    expect(mocks.getReviewDecision).toHaveBeenCalledOnce();
    expect(mocks.hasProceeded).toHaveBeenCalledOnce();
  });

  it('rechecks proceeded state when a cached review has no saved decision and the learner has not proceeded', async () => {
    mocks.hasProceeded.mockResolvedValue(false);
    setupApp();
    await waitFor(() => expect(mocks.getReview).toHaveBeenCalledOnce());

    fireEvent.click(screen.getByRole('button', { name: 'open exam report' }));

    await waitFor(() => expect(mocks.hasProceeded).toHaveBeenCalledTimes(2));
    expect(mocks.getReview).toHaveBeenCalledOnce();
    expect(mocks.getReviewDecision).toHaveBeenCalledOnce();
  });

  it.each([
    { layout: 'mobile', isDesktop: false, finishPromptVisible: true },
    { layout: 'desktop', isDesktop: true, finishPromptVisible: false },
  ])('shows the legacy finish prompt only in the $layout tree', async ({ isDesktop, finishPromptVisible }) => {
    setupApp(isDesktop);
    await waitFor(() => expect(mocks.getReview).toHaveBeenCalledOnce());

    fireEvent.click(screen.getByTestId('save-finish'));

    await waitFor(() => expect(mocks.recordDecision).toHaveBeenCalledOnce());
    expect(mocks.recordRecommendationEvent).toHaveBeenCalledOnce();
    expect(mocks.recordRecommendationEvent).toHaveBeenCalledWith('user-1', 'finish_for_now', 'practice');
    expect(screen.queryByText('workspace.examReview.startRecommendedPath') !== null).toBe(finishPromptVisible);
  });

  it('keeps an existing decision authoritative and reports a conflicting save without recording an event', async () => {
    mocks.recordDecision.mockResolvedValue({
      wasCreated: false,
      decision: { choice: 'study', note: 'Symbols', decidedAt: '2026-12-01T00:00:00Z' },
    });
    setupApp();
    await waitFor(() => expect(mocks.getReview).toHaveBeenCalledOnce());

    fireEvent.click(screen.getByTestId('save-finish'));

    await waitFor(() => expect(screen.getByTestId('decision-error').textContent).toBe('workspace.examReview.alreadyDecided'));
    expect(mocks.recordRecommendationEvent).not.toHaveBeenCalled();
  });

  it('does not record a recommendation event for an already-saved matching decision', async () => {
    mocks.recordDecision.mockResolvedValue({
      wasCreated: false,
      decision: { choice: 'finish_for_now', note: null, decidedAt: '2026-12-01T00:00:00Z' },
    });
    setupApp();
    await waitFor(() => expect(mocks.getReview).toHaveBeenCalledOnce());

    fireEvent.click(screen.getByTestId('save-finish'));

    await waitFor(() => expect(mocks.recordDecision).toHaveBeenCalledOnce());
    expect(screen.getByTestId('decision-error').textContent).toBe('');
    expect(mocks.recordRecommendationEvent).not.toHaveBeenCalled();
  });

  it.each([
    { action: 'continue-practice', mode: 'practice' },
    { action: 'continue-study', mode: 'study' },
  ])('continues a saved $mode choice through the shared mode handler', async ({ action, mode }) => {
    setupApp();
    await waitFor(() => expect(mocks.getReview).toHaveBeenCalledOnce());

    fireEvent.click(screen.getByTestId(action));

    await waitFor(() => expect(mocks.changeMode).toHaveBeenCalledWith(mode));
  });

  it('starts a new Standard Interview only for the new-interview decision', async () => {
    setupApp();
    await waitFor(() => expect(mocks.getReview).toHaveBeenCalledOnce());

    fireEvent.click(screen.getByTestId('continue-new-interview'));

    await waitFor(() => expect(mocks.startStandardInterview).toHaveBeenCalledWith('new'));
    expect(mocks.changeMode).not.toHaveBeenCalled();
  });

  it.each([
    { action: 'continue-finish', choice: 'finish-for-now' },
    { action: 'continue-review', choice: 'review-answers' },
  ])('does not start a session for the $choice decision', async ({ action }) => {
    const manager = setupApp();
    await waitFor(() => expect(mocks.getReview).toHaveBeenCalledOnce());

    fireEvent.click(screen.getByTestId(action));

    await waitFor(() => expect(manager.startStandardInterview).not.toHaveBeenCalled());
    expect(manager.changeMode).not.toHaveBeenCalled();
  });
});
