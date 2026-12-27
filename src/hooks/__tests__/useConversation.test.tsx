import { describe, it, expect, vi, beforeEach, afterEach, type Mocked, type MockedFunction } from 'vitest';
import { renderHook, act, waitFor, fireEvent, cleanup } from '@testing-library/react';
import React from 'react';
import { useConversation } from '../useConversation';
import { ConversationContext, conversationReducer } from '../../context/conversationContextTypes';
import { ConversationProvider } from '../../context/ConversationContext';
import { useWhisper } from '../useWhisper';
import { ApiClient, ApiError } from '../../services/apiClient';
import { ChatPersistenceService } from '../../services/chatPersistenceService';
import { fetchDailyProgressStats } from '../../services/liveProgressService';
import { MockExamService } from '../../services/mockExamService';
import { analytics } from '../../analytics';
import { buildRecommendedActions } from '../../utils/recommendationActions';

type TranscriptResponse = Awaited<ReturnType<ApiClient['postTranscript']>>;
type ConversationAction = Parameters<typeof conversationReducer>[1];
type StandaloneAssistantAction = Extract<ConversationAction, {
  type: 'ADD_STANDALONE_ASSISTANT_MESSAGE';
}>;

const transcriptResponse = (overrides: Partial<TranscriptResponse> = {}): TranscriptResponse => ({
  responseText: '',
  audioData: new ArrayBuffer(0),
  verdict: null,
  verdictSegmentIndex: null,
  needsConfirmation: false,
  nextItemId: null,
  nextQuestion: null,
  assistantSegments: [],
  examRunId: null,
  examCompleted: false,
  examReport: null,
  examReviewId: null,
  examStage: null,
  modeGoalPending: false,
  modeReadyPending: false,
  examIntro: null,
  ...overrides,
});

const panelFacts = {
  coverage: { seen: 12, mastered: 8, poolSize: 128 },
  categories: [
    {
      categoryId: 'symbols',
      title: 'Symbols',
      poolSize: 20,
      seen: 5,
      coverage: 0.25,
      statusCounts: { unseen: 15, lapsed: 0, mastered: 2, solid: 1, shaky: 2, learning: 0 },
      dueCount: 2,
    },
  ],
  pacing: { proposedWeeklyTarget: 25 },
  items: { 'q-1': { status: 'shaky', dueAt: null } },
};

const panelPlanResponse = (engineMode: 'on' | 'off') => ({
  plan: {
    engineVersion: 'reco-1.0.0',
    generatedAt: '2026-11-29T00:00:00.000Z',
    degraded: false,
    degradedReasons: [],
    primary: {
      id: 'start_mode:practice',
      type: 'start_mode',
      params: { mode: 'practice' },
    },
    secondary: [],
    progress: panelFacts,
  },
  snapshotId: `snapshot-${engineMode}-panel`,
  engineMode,
});

const serverPlanResponse = (engineMode: 'on' | 'off') => ({
  plan: {
    engineVersion: 'reco-1.0.0',
    generatedAt: '2026-11-29T00:00:00.000Z',
    degraded: false,
    degradedReasons: [],
    primary: {
      id: 'start_mode:practice',
      type: 'start_mode',
      params: { mode: 'practice' },
    },
    secondary: [],
    ...panelFacts,
  },
  snapshotId: `snapshot-${engineMode}-server`,
  engineMode,
});

vi.mock('../useWhisper', () => ({
  useWhisper: vi.fn(),
}));

vi.mock('../../analytics', () => ({
  analytics: {
    track: vi.fn(),
  },
}));

vi.mock('../../services/liveProgressService', () => ({
  fetchDailyProgressStats: vi.fn().mockResolvedValue(null),
}));

vi.mock('../../services/mockExamService', () => ({
  MockExamService: {
    getLatestInProgress: vi.fn().mockResolvedValue(null),
  },
}));

vi.mock('../../logger', () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}));

vi.mock('../../services/chatPersistenceService', async () => {
  const actual = await vi.importActual<typeof import('../../services/chatPersistenceService')>(
    '../../services/chatPersistenceService',
  );
  return {
    ...actual,
    ChatPersistenceService: {
      getDeviceLocalDate: vi.fn(() => '2026-10-26'),
      getSessionDate: vi.fn(() => '2026-10-26'),
      getOrCreateDailySession: vi.fn().mockResolvedValue({ id: 'daily-session', current_item_id: null, mode_goal_pending: false, current_mode: 'standard', test_version: '2020', include_english_simulation: false }),
      saveDailySessionState: vi.fn().mockResolvedValue(undefined),
      createSession: vi.fn().mockResolvedValue(null),
      closeSession: vi.fn().mockResolvedValue(undefined),
      persistMessage: vi.fn().mockResolvedValue(null),
      loadRecentMessages: vi.fn().mockResolvedValue({ messages: [], hasMore: false, oldestCursor: null }),
      loadOlderMessages: vi.fn().mockResolvedValue({ messages: [], hasMore: false, oldestCursor: null }),
      getReportCatchUpSession: vi.fn().mockResolvedValue(null),
    },
  };
});

describe('Orchestration Hook Runtime Validation: useConversation', () => {
  // Functional execution context tracker references
  let mockDispatch: MockedFunction<(action: ConversationAction) => void>;
  let mockStartRecording: any;
  let mockStopRecording: any;
  let mockApiClient: Mocked<ApiClient>;
  let mockAudioInstance: any;
  let mockContextValue: any;

  beforeEach(() => {
    sessionStorage.clear();
    mockDispatch = vi.fn((action: ConversationAction) => {
      if (action.type === 'SET_INTERIM_TRANSCRIPT') {
        mockContextValue.state = conversationReducer(mockContextValue.state, action);
      } else if (
        action.type === 'SEND_MESSAGE_START'
        || action.type === 'START_SESSION'
        || action.type === 'END_SESSION'
        || action.type === 'CLEAR_CONVERSATION'
      ) {
        mockContextValue.state = { ...mockContextValue.state, interimTranscript: '' };
      }
    });
    mockStartRecording = vi.fn().mockResolvedValue(true);
    mockStopRecording = vi.fn();

    mockContextValue = {
      state: {
        conversationHistory: [],
        appStatus: 'idle',
        isSessionActive: false,
        sessionTime: 42,
        errorMessage: null,
      },
      dispatch: mockDispatch,
    };

    (useWhisper as any).mockReturnValue({
      currentState: 'IDLE',
      displayTranscript: '',
      finalTranscript: '',
      isModelLoading: false,
      isVadReady: true,
      isTranscribing: false,
      startRecording: mockStartRecording,
      stopRecording: mockStopRecording,
      pauseVAD: vi.fn(),
      resumeVAD: vi.fn(),
      clearTranscript: vi.fn(),
    });

    // Construct a type-safe mock API Client instance mirror
    mockApiClient = {
      postTranscript: vi.fn(),
      postSessionStart: vi.fn(),
      postSilenceNudge: vi.fn(),
      postModeTransition: vi.fn(),
      postRecommendationPlan: vi.fn().mockResolvedValue(serverPlanResponse('off')),
      postRecommendationEvent: vi.fn().mockResolvedValue({ recorded: true }),
      synthesizeSpeechText: vi.fn().mockResolvedValue(new ArrayBuffer(8)),
      completeSession: vi.fn().mockResolvedValue({
        date: '2026-10-12',
        reportMarkdown: 'Overall Session Summary\nYou answered ten questions.',
      }),
    } as unknown as Mocked<ApiClient>;
    vi.mocked(ChatPersistenceService.createSession).mockResolvedValue(null);
    vi.mocked(ChatPersistenceService.getOrCreateDailySession).mockResolvedValue({
      id: 'daily-session',
      current_item_id: null,
      mode_goal_pending: false,
      mode_ready_pending: false,
      current_mode: 'standard',
      test_version: '2020',
      include_english_simulation: false,
    });
    vi.mocked(MockExamService.getLatestInProgress).mockResolvedValue(null);
    vi.mocked(ChatPersistenceService.getReportCatchUpSession).mockResolvedValue(null);

    // 1. FIXED: Inject a resilient, runtime mock for the global HTMLAudioElement tracking fixture
    mockAudioInstance = {
      play: vi.fn().mockResolvedValue(undefined),
      pause: vi.fn(),
      currentTime: 0,
      onended: null as (() => void) | null,
      onerror: null,
    };
    
    vi.stubGlobal('Audio', vi.fn().mockImplementation(() => mockAudioInstance));
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:mock-stream-url'),
      revokeObjectURL: vi.fn(),
    });
  });

  afterEach(() => {
    // Unmount while the URL stub is still installed: the hook's teardown
    // revokes its blob URL, and a throwing unmount would leave stale hooks
    // alive to consume the next test's mocks.
    cleanup();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('demotes a listening status to error once a mic failure is known', async () => {
    // Reducer paths that settle a turn restore 'listening'; that restoration
    // must not stand while the mic is known to be unavailable.
    mockContextValue.state = { ...mockContextValue.state, appStatus: 'listening', isSessionActive: true };
    (useWhisper as any).mockReturnValue({
      currentState: 'IDLE',
      displayTranscript: '',
      finalTranscript: '',
      isModelLoading: false,
      isVadReady: true,
      isTranscribing: false,
      startRecording: mockStartRecording,
      stopRecording: mockStopRecording,
      pauseVAD: vi.fn(),
      resumeVAD: vi.fn(),
      clearTranscript: vi.fn(),
      micError: 'Microphone access is needed for voice practice.',
    });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    renderHook(() => useConversation({ apiClient: mockApiClient }), { wrapper });

    await waitFor(() => {
      expect(mockDispatch).toHaveBeenCalledWith({ type: 'SET_STATUS', payload: 'error' });
    });
  });

  it('should keep text-mode responses silent', async () => {
    const syntheticBuffer = new ArrayBuffer(8);
    mockApiClient.postTranscript.mockResolvedValue(transcriptResponse({
      responseText: 'Welcome to the Immigo interaction matrix layer.',
      audioData: syntheticBuffer,
    }));

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );

    const { result } = renderHook(() => useConversation({ apiClient: mockApiClient }), { wrapper });

    // Execute transmission prompt processing loops inside isolated context ticks
    await act(async () => {
      await result.current.sendTextMessage('Initialize secure system calibration sequence.');
    });

    // 2. FIXED: Assert absolute execution alignment matching echo suppression gates
    expect(mockStopRecording).not.toHaveBeenCalled();
    expect(mockAudioInstance.play).not.toHaveBeenCalled();
    // Text-mode answers render in full (no typewriter); the turn still settles.
    await waitFor(() => {
      expect(mockDispatch).toHaveBeenCalledWith({ type: 'FINISH_ASSISTANT_RESPONSE' });
    }, { timeout: 4000 });
  });

  it('opens the microphone without playing another opening response', async () => {
    mockApiClient.postSessionStart.mockResolvedValue(transcriptResponse({
      nextItemId: 'q-1',
      nextQuestion: 'Question one?',
    }));
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(() => useConversation({ apiClient: mockApiClient }), { wrapper });

    await act(async () => {
      await result.current.startSession();
    });

    expect(mockAudioInstance.play).not.toHaveBeenCalled();
    expect(mockStartRecording).toHaveBeenCalledOnce();
    expect(mockDispatch).toHaveBeenCalledWith({ type: 'SET_STATUS', payload: 'listening' });
  });

  it('does not report listening when the microphone cannot be acquired', async () => {
    // The mic is never guaranteed on this attempt (permission denied / dead
    // device). The conversation status must NOT flip to listening.
    mockStartRecording.mockResolvedValueOnce(false);
    mockApiClient.postSessionStart.mockResolvedValue(transcriptResponse({
      nextItemId: 'q-1',
      nextQuestion: 'Question one?',
    }));
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(() => useConversation({ apiClient: mockApiClient }), { wrapper });

    await act(async () => {
      await result.current.startSession();
    });

    expect(mockStartRecording).toHaveBeenCalledOnce();
    expect(mockDispatch).not.toHaveBeenCalledWith({ type: 'SET_STATUS', payload: 'listening' });
    expect(mockDispatch).toHaveBeenCalledWith({ type: 'SET_STATUS', payload: 'error' });
  });

  it('leaves voice mode and ends the voice session when the microphone cannot be acquired', async () => {
    // A denied or failed mic must not park the learner in voice mode with the
    // text composer disabled.
    mockStartRecording.mockResolvedValueOnce(false);
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(() => useConversation({
      apiClient: mockApiClient,
      userId: 'user-1',
      simulationMode: 'practice',
      activityGate: { isActive: true, activityId: 'activity-1' },
    }), { wrapper });

    let started: boolean | undefined;
    await act(async () => {
      started = await result.current.startVoiceMode();
    });

    expect(started).toBe(false);
    expect(mockDispatch).toHaveBeenCalledWith({ type: 'START_SESSION' });
    expect(mockDispatch).toHaveBeenCalledWith({ type: 'END_SESSION' });
    expect(result.current.isVoiceSessionActive).toBe(false);
  });

  it('keeps a recognized user bubble visible across empty interim-transcript pauses', async () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result, rerender } = renderHook(() => useConversation({ apiClient: mockApiClient }), { wrapper });

    (useWhisper as any).mockReturnValue({
      currentState: 'SPECULATIVE',
      displayTranscript: 'I think the answer is the executive branch',
      finalTranscript: '',
      isModelLoading: false,
      isVadReady: true,
      isTranscribing: false,
      startRecording: mockStartRecording,
      stopRecording: mockStopRecording,
    });
    rerender();
    await waitFor(() => {
      expect(result.current.interimTranscript).toBe('I think the answer is the executive branch');
    });

    (useWhisper as any).mockReturnValue({
      currentState: 'LISTENING',
      displayTranscript: '',
      finalTranscript: '',
      isModelLoading: false,
      isVadReady: true,
      isTranscribing: false,
      startRecording: mockStartRecording,
      stopRecording: mockStopRecording,
    });
    rerender();
    expect(result.current.interimTranscript).toBe('I think the answer is the executive branch');
  });

  it('does not show a progress card or write a report at the ten-answer milestone', async () => {
    mockContextValue.state.sessionId = 'report-session';
    vi.mocked(fetchDailyProgressStats).mockImplementation(async () => ({
      answered: 10,
      correct: 10,
      incorrect: 0,
      partial: 0,
      accuracyPct: 100,
      missedItemIds: [],
    }));
    mockApiClient.postTranscript.mockResolvedValue(transcriptResponse({
      responseText: 'Correct. Next question.',
      verdict: 'correct',
      nextItemId: 'q-next',
      nextQuestion: 'Next question?',
    }));

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(() => useConversation({
      apiClient: mockApiClient,
      userId: 'user-1',
      simulationMode: 'practice',
    }), { wrapper });
    await waitFor(() => expect(fetchDailyProgressStats).toHaveBeenCalled());

    for (let answer = 0; answer < 10; answer += 1) {
      await act(async () => {
        await result.current.sendTextMessage(`Answer ${answer + 1}`);
      });
    }

    // PR-2 removed the ten-answer milestone: the report is written by the
    // activity lifecycle at start/end, never by a mid-practice count.
    expect(mockApiClient.completeSession).not.toHaveBeenCalled();
    const progressCards = mockDispatch.mock.calls
      .map(([action]) => action)
      .filter((action): action is StandaloneAssistantAction =>
        action.type === 'ADD_STANDALONE_ASSISTANT_MESSAGE'
        && action.payload.presentation === 'progress'
      );
    expect(progressCards).toHaveLength(0);
    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'SET_LIVE_STATS',
      payload: expect.objectContaining({ answered: 10 }),
    });
  });

  it('keeps practice answer writes independent of report generation after the milestone removal', async () => {
    vi.mocked(fetchDailyProgressStats).mockResolvedValue({
      answered: 20,
      correct: 20,
      incorrect: 0,
      partial: 0,
      accuracyPct: 100,
      missedItemIds: [],
    });
    mockApiClient.postTranscript.mockResolvedValue(transcriptResponse({
      responseText: 'Correct. Next question.',
      verdict: 'correct',
      nextItemId: 'q-next',
      nextQuestion: 'Next question?',
    }));

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(() => useConversation({
      apiClient: mockApiClient,
      userId: 'user-1',
      simulationMode: 'practice',
    }), { wrapper });

    for (let answer = 0; answer < 20; answer += 1) {
      await act(async () => {
        await result.current.sendTextMessage(`Answer ${answer + 1}`);
      });
    }

    await waitFor(() => expect(mockDispatch).toHaveBeenCalledWith({
      type: 'SET_LIVE_STATS',
      payload: expect.objectContaining({ answered: 20 }),
    }));
    expect(mockApiClient.completeSession).not.toHaveBeenCalled();
  });

  it('closes a text-only session when the server marks the set complete', async () => {
    const onSetComplete = vi.fn();
    mockApiClient.postTranscript.mockResolvedValue(transcriptResponse({
      responseText: 'That is the end of this set.',
      verdict: 'correct',
      nextItemId: null,
      nextQuestion: null,
      activityProgress: { answered: 5, setSize: 5, complete: true, endReason: 'set_complete' },
    }));
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(() => useConversation({
      apiClient: mockApiClient,
      userId: 'user-1',
      simulationMode: 'practice',
      onSetComplete,
      activityGate: { isActive: true, activityId: 'activity-1' },
    }), { wrapper });

    await act(async () => {
      await result.current.sendTextMessage('Final answer');
    });

    expect(onSetComplete).toHaveBeenCalledWith('set_complete');
    expect(mockDispatch).toHaveBeenCalledWith({ type: 'END_SESSION' });
  });

  it('never refreshes a Standard Interview report mid-simulation or on completion; the activity end writes it', async () => {
    mockContextValue.state.sessionId = 'report-session';
    vi.mocked(MockExamService.getLatestInProgress).mockResolvedValue({
      id: 'exam-1',
      test_version: '2020',
      current_index: 8,
      question_ids: ['q-1', 'q-2'],
      correct_count: 8,
      incorrect_count: 0,
      include_english_simulation: false,
      english_stage: 'none',
    });
    mockApiClient.postSessionStart.mockResolvedValue(transcriptResponse({
      responseText: 'Let’s continue. Question nine?',
      nextItemId: 'q-9',
      nextQuestion: 'Question nine?',
      examRunId: 'exam-1',
    }));
    mockApiClient.postTranscript.mockResolvedValue(transcriptResponse({
      responseText: 'Correct. Next question.',
      verdict: 'correct',
      nextItemId: 'q-next',
      nextQuestion: 'Next question?',
      examRunId: 'exam-1',
    }));

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(() => useConversation({
      apiClient: mockApiClient,
      userId: 'user-1',
      simulationMode: 'standard',
    }), { wrapper });
    await waitFor(() => expect(result.current.hasUnfinishedStandardInterview).toBe(true));

    await act(async () => {
      await result.current.startStandardInterview('resume', { origin: 'resume' });
    });
    for (let answer = 0; answer < 10; answer += 1) {
      await act(async () => {
        await result.current.sendTextMessage(`Answer ${answer + 1}`);
      });
    }
    expect(mockApiClient.completeSession).not.toHaveBeenCalled();

    mockApiClient.postTranscript.mockResolvedValueOnce(transcriptResponse({
      responseText: 'Your interview is complete.',
      examCompleted: true,
      examReviewId: 'review-1',
    }));
    await act(async () => {
      await result.current.sendTextMessage('Final answer');
    });
    // F-12: completion ends the activity as `completed`; the activity end
    // writes the report (`activity_ended`), so the hook writes none.
    expect(mockApiClient.completeSession).not.toHaveBeenCalled();
  });

  it('T2.2 writes no report on a completed interview or a replayed completion event', async () => {
    mockContextValue.state.sessionId = 'daily-session';
    vi.mocked(MockExamService.getLatestInProgress).mockResolvedValue({
      id: 'exam-dup',
      test_version: '2020',
      current_index: 18,
      question_ids: ['q-1', 'q-2'],
      correct_count: 12,
      incorrect_count: 2,
      include_english_simulation: false,
      english_stage: 'none',
      session_id: 'daily-session',
    });
    mockApiClient.postSessionStart.mockResolvedValue(transcriptResponse({
      responseText: 'Question nineteen?',
      nextItemId: 'q-19',
      nextQuestion: 'Question nineteen?',
      examRunId: 'exam-dup',
    }));
    mockApiClient.postTranscript
      .mockResolvedValueOnce(transcriptResponse({
        responseText: 'Your interview is complete.',
        examCompleted: true,
        examReviewId: 'review-dup',
      }))
      .mockResolvedValueOnce(transcriptResponse({
        responseText: 'Your interview is complete.',
        examCompleted: true,
        examReviewId: 'review-dup',
      }));

    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-dup', simulationMode: 'standard' }),
      { wrapper: ConversationProvider },
    );
    await waitFor(() => expect(result.current.hasUnfinishedStandardInterview).toBe(true));
    await act(async () => {
      await result.current.startStandardInterview('resume', { origin: 'resume' });
    });

    await act(async () => {
      await result.current.sendTextMessage('Final answer');
    });
    expect(mockApiClient.completeSession).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.sendTextMessage('Replayed completion');
    });
    await act(async () => { await Promise.resolve(); });
    expect(mockApiClient.completeSession).not.toHaveBeenCalled();
  });

  it('F-02 notifies the activity coordinator once when the interview completes', async () => {
    mockContextValue.state.sessionId = 'daily-session';
    vi.mocked(MockExamService.getLatestInProgress).mockResolvedValue({
      id: 'exam-notify',
      test_version: '2020',
      current_index: 18,
      question_ids: ['q-1', 'q-2'],
      correct_count: 12,
      incorrect_count: 2,
      include_english_simulation: false,
      english_stage: 'none',
      session_id: 'daily-session',
    });
    mockApiClient.postSessionStart.mockResolvedValue(transcriptResponse({
      responseText: 'Question nineteen?',
      nextItemId: 'q-19',
      nextQuestion: 'Question nineteen?',
      examRunId: 'exam-notify',
    }));
    mockApiClient.postTranscript
      .mockResolvedValueOnce(transcriptResponse({
        responseText: 'Your interview is complete.',
        examCompleted: true,
        examReviewId: 'exam-notify',
      }))
      .mockResolvedValueOnce(transcriptResponse({
        responseText: 'Your interview is complete.',
        examCompleted: true,
        examReviewId: 'exam-notify',
      }));
    const onExamCompleted = vi.fn();

    const { result } = renderHook(
      () => useConversation({
        apiClient: mockApiClient,
        userId: 'user-notify',
        simulationMode: 'standard',
        onExamCompleted,
      }),
      { wrapper: ConversationProvider },
    );
    await waitFor(() => expect(result.current.hasUnfinishedStandardInterview).toBe(true));
    await act(async () => {
      await result.current.startStandardInterview('resume', { origin: 'resume' });
    });

    await act(async () => {
      await result.current.sendTextMessage('Final answer');
    });
    await waitFor(() => expect(onExamCompleted).toHaveBeenCalledOnce());
    expect(onExamCompleted).toHaveBeenCalledWith('exam-notify');

    await act(async () => {
      await result.current.sendTextMessage('Replayed completion');
    });
    await act(async () => { await Promise.resolve(); });
    expect(onExamCompleted).toHaveBeenCalledOnce();
  });

  it('T2.3 leaves the superseded interview report to the activity end, not the hook', async () => {
    vi.mocked(MockExamService.getLatestInProgress).mockResolvedValue({
      id: 'exam-superseded',
      test_version: '2020',
      current_index: 4,
      question_ids: ['q-1', 'q-2'],
      correct_count: 2,
      incorrect_count: 1,
      include_english_simulation: false,
      english_stage: 'none',
      session_id: 'superseded-session',
    });
    mockApiClient.postSessionStart.mockResolvedValue(transcriptResponse({
      responseText: 'Question one?',
      nextItemId: 'q-1',
      nextQuestion: 'Question one?',
      examRunId: 'exam-new',
    }));

    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-start-new', simulationMode: 'standard' }),
      { wrapper: ConversationProvider },
    );
    await waitFor(() => expect(result.current.hasUnfinishedStandardInterview).toBe(true));
    await act(async () => {
      await result.current.startStandardInterview('new', { origin: 'recommended' });
    });

    // F-12: the superseded exam's activity is ended by the start path in
    // App.tsx, which writes the single `activity_ended` report.
    await act(async () => { await Promise.resolve(); });
    expect(mockApiClient.completeSession).not.toHaveBeenCalled();
  });

  it('T2.3 does not regenerate a report when Start new fails', async () => {
    vi.mocked(MockExamService.getLatestInProgress).mockResolvedValue({
      id: 'exam-start-fail',
      test_version: '2020',
      current_index: 4,
      question_ids: ['q-1', 'q-2'],
      correct_count: 2,
      incorrect_count: 1,
      include_english_simulation: false,
      english_stage: 'none',
      session_id: 'superseded-session',
    });
    mockApiClient.postSessionStart.mockRejectedValue(new Error('session start failed'));

    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-start-fail', simulationMode: 'standard' }),
      { wrapper: ConversationProvider },
    );
    await waitFor(() => expect(result.current.hasUnfinishedStandardInterview).toBe(true));

    let started = true;
    await act(async () => {
      started = await result.current.startStandardInterview('new', { origin: 'recommended' });
    });

    expect(started).toBe(false);
    expect(mockApiClient.completeSession).not.toHaveBeenCalled();
  }, 10000);

  it('T2.4 ending or clearing an unfinished interview writes no report', async () => {
    mockContextValue.state.sessionId = 'daily-session';
    vi.mocked(MockExamService.getLatestInProgress).mockResolvedValue({
      id: 'exam-unfinished-end',
      test_version: '2020',
      current_index: 4,
      question_ids: ['q-1', 'q-2'],
      correct_count: 2,
      incorrect_count: 1,
      include_english_simulation: false,
      english_stage: 'none',
      session_id: 'daily-session',
    });

    const ended = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-end', simulationMode: 'standard' }),
      { wrapper: ConversationProvider },
    );
    await waitFor(() => expect(ended.result.current.hasUnfinishedStandardInterview).toBe(true));
    await act(async () => {
      await ended.result.current.endSession();
    });
    expect(mockApiClient.completeSession).not.toHaveBeenCalled();

    cleanup();
    mockContextValue.state.sessionId = 'daily-session';
    const cleared = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-clear', simulationMode: 'standard' }),
      { wrapper: ConversationProvider },
    );
    await waitFor(() => expect(cleared.result.current.hasUnfinishedStandardInterview).toBe(true));
    await act(async () => {
      await cleared.result.current.clearConversation();
    });
    expect(mockApiClient.completeSession).not.toHaveBeenCalled();
  });

  it('T2.4 ending or clearing a Practice conversation writes no report', async () => {
    mockContextValue.state.sessionId = 'practice-session';
    vi.mocked(MockExamService.getLatestInProgress).mockResolvedValue(null);

    const ended = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-practice-end', simulationMode: 'practice' }),
      { wrapper: ConversationProvider },
    );
    await act(async () => {
      await ended.result.current.endSession();
    });
    expect(mockApiClient.completeSession).not.toHaveBeenCalled();

    cleanup();
    mockContextValue.state.sessionId = 'practice-session';
    const cleared = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-practice-clear', simulationMode: 'practice' }),
      { wrapper: ConversationProvider },
    );
    await act(async () => {
      await cleared.result.current.clearConversation();
    });
    expect(mockApiClient.completeSession).not.toHaveBeenCalled();
  });

  it('T2.4 a reload during an unfinished interview skips catch-up', async () => {
    vi.mocked(MockExamService.getLatestInProgress).mockResolvedValue({
      id: 'exam-unfinished-reload',
      test_version: '2020',
      current_index: 4,
      question_ids: ['q-1', 'q-2'],
      correct_count: 2,
      incorrect_count: 1,
      include_english_simulation: false,
      english_stage: 'none',
      session_id: 'daily-session',
    });
    vi.mocked(ChatPersistenceService.getReportCatchUpSession).mockResolvedValue('catch-up-session');

    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-reload', simulationMode: 'standard' }),
      { wrapper: ConversationProvider },
    );
    await waitFor(() => expect(result.current.hasUnfinishedStandardInterview).toBe(true));
    await act(async () => { await Promise.resolve(); });

    expect(ChatPersistenceService.getReportCatchUpSession).not.toHaveBeenCalled();
    expect(mockApiClient.completeSession).not.toHaveBeenCalled();
  });

  it('T2.5 catches up one report per user and local day and retries nothing on rerender', async () => {
    vi.mocked(ChatPersistenceService.getReportCatchUpSession).mockResolvedValue('catch-up-session');

    const { rerender } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-catch-up', simulationMode: 'practice' }),
      { wrapper: ConversationProvider },
    );

    await waitFor(() => expect(mockApiClient.completeSession).toHaveBeenCalledOnce());
    expect(mockApiClient.completeSession).toHaveBeenCalledWith('catch-up-session', { reason: 'viewed' });
    expect(ChatPersistenceService.getReportCatchUpSession)
      .toHaveBeenCalledWith('user-catch-up', '2026-10-26');

    rerender();
    await act(async () => { await Promise.resolve(); });
    expect(ChatPersistenceService.getReportCatchUpSession).toHaveBeenCalledOnce();
    expect(mockApiClient.completeSession).toHaveBeenCalledOnce();
  });

  it('T2.5 skips catch-up when the report is already newer than the exam', async () => {
    vi.mocked(ChatPersistenceService.getReportCatchUpSession).mockResolvedValue(null);

    renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-catch-up-current', simulationMode: 'practice' }),
      { wrapper: ConversationProvider },
    );

    await waitFor(() => expect(ChatPersistenceService.getReportCatchUpSession).toHaveBeenCalledOnce());
    expect(mockApiClient.completeSession).not.toHaveBeenCalled();
  });

  it('never adds a progress card after ten voice answers', async () => {
    mockContextValue.state.sessionId = 'voice-session';
    mockContextValue.state.isSessionActive = true;
    vi.mocked(fetchDailyProgressStats).mockResolvedValue({
      answered: 10,
      correct: 10,
      incorrect: 0,
      partial: 0,
      accuracyPct: 100,
      missedItemIds: [],
    });
    mockApiClient.postTranscript.mockResolvedValue(transcriptResponse({
      responseText: 'Correct. Next question.',
      audioData: new ArrayBuffer(8),
      verdict: 'correct',
      nextItemId: 'q-next',
      nextQuestion: 'Next question?',
    }));

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(() => useConversation({
      apiClient: mockApiClient,
      userId: 'user-1',
      simulationMode: 'practice',
    }), { wrapper });
    await waitFor(() => expect(fetchDailyProgressStats).toHaveBeenCalled());

    await act(async () => {
      await result.current.startVoiceMode();
      await result.current.sendTextMessage('The answer', 'voice');
    });

    const progressCard = mockDispatch.mock.calls
      .map(([action]) => action)
      .find((action): action is StandaloneAssistantAction =>
        action.type === 'ADD_STANDALONE_ASSISTANT_MESSAGE'
        && action.payload.presentation === 'progress'
      );
    expect(progressCard).toBeUndefined();
    expect(mockApiClient.synthesizeSpeechText).not.toHaveBeenCalled();
  });

  it('never adds a silent activity card while the user is already transcribing', async () => {
    mockContextValue.state.sessionId = 'voice-session';
    mockContextValue.state.isSessionActive = true;
    vi.mocked(fetchDailyProgressStats).mockResolvedValue({
      answered: 10,
      correct: 10,
      incorrect: 0,
      partial: 0,
      accuracyPct: 100,
      missedItemIds: [],
    });
    mockApiClient.postTranscript.mockResolvedValue(transcriptResponse({
      responseText: 'Correct. Next question.',
      audioData: new ArrayBuffer(8),
      verdict: 'correct',
      nextItemId: 'q-next',
      nextQuestion: 'Next question?',
    }));

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(() => useConversation({
      apiClient: mockApiClient,
      userId: 'user-1',
      simulationMode: 'practice',
    }), { wrapper });
    await waitFor(() => expect(fetchDailyProgressStats).toHaveBeenCalled());

    await act(async () => {
      await result.current.startVoiceMode();
      await result.current.sendTextMessage('The answer', 'voice');
    });

    const progressCard = mockDispatch.mock.calls
      .map(([action]) => action)
      .find((action): action is StandaloneAssistantAction =>
        action.type === 'ADD_STANDALONE_ASSISTANT_MESSAGE'
        && action.payload.presentation === 'progress'
      );
    expect(progressCard).toBeUndefined();
    expect(mockApiClient.synthesizeSpeechText).not.toHaveBeenCalled();
  });

  it('creates a reportable Practice session for text-only graded answers', async () => {
    vi.mocked(ChatPersistenceService.getOrCreateDailySession).mockResolvedValue({
      id: 'daily-session',
      current_item_id: 'q-next',
      mode_goal_pending: false,
      mode_ready_pending: false,
      current_mode: 'practice',
      test_version: '2020',
      include_english_simulation: false,
      local_date: '2026-10-26',
      local_timezone: 'UTC',
    });
    vi.mocked(ChatPersistenceService.createSession).mockResolvedValue('text-session');
    let statsReadCount = 0;
    vi.mocked(fetchDailyProgressStats).mockImplementation(async () => ({
      answered: ++statsReadCount,
      correct: statsReadCount,
      incorrect: 0,
      partial: 0,
      accuracyPct: 100,
      missedItemIds: [],
    }));
    mockApiClient.postTranscript.mockResolvedValue(transcriptResponse({
      responseText: 'Correct. Next question.',
      verdict: 'correct',
      nextItemId: 'q-next',
      nextQuestion: 'Next question?',
    }));
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(() => useConversation({
      apiClient: mockApiClient,
      userId: 'user-1',
      simulationMode: 'practice',
    }), { wrapper });

    for (let answer = 0; answer < 10; answer += 1) {
      await act(async () => {
        await result.current.sendTextMessage(`Text answer ${answer + 1}`);
      });
    }

    expect(ChatPersistenceService.getOrCreateDailySession).toHaveBeenCalled();
    expect(mockApiClient.postTranscript).toHaveBeenLastCalledWith(
      'Text answer 10',
      expect.any(Array),
      'daily-session',
      'q-next',
      false,
      expect.any(Object),
    );
    expect(fetchDailyProgressStats).toHaveBeenCalledWith('user-1', 'UTC');
    expect(mockApiClient.postTranscript).toHaveBeenNthCalledWith(
      1,
      'Text answer 1',
      expect.any(Array),
      'daily-session',
      'q-next',
      false,
      expect.objectContaining({ openingResponse: true }),
    );
    expect(analytics.track).toHaveBeenCalledWith('session_started', { mode: 'text' });
    // PR-2: the hook no longer writes a report at a ten-answer milestone.
    expect(mockApiClient.completeSession).not.toHaveBeenCalled();
    expect(mockStartRecording).not.toHaveBeenCalled();
  });

  it('continues the same persisted session when voice is enabled after text practice', async () => {
    vi.mocked(ChatPersistenceService.createSession).mockResolvedValue('text-session');
    mockApiClient.postTranscript.mockResolvedValue(transcriptResponse({
      responseText: 'How many senators are there?',
      nextItemId: 'q-next',
      nextQuestion: 'How many senators are there?',
    }));
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(() => useConversation({ apiClient: mockApiClient, userId: 'user-1' }), { wrapper });

    await act(async () => {
      await result.current.sendTextMessage('I am ready to practice');
    });
    await act(async () => {
      await result.current.startSession();
    });

    expect(ChatPersistenceService.getOrCreateDailySession).toHaveBeenCalled();
    expect(mockApiClient.postSessionStart).not.toHaveBeenCalled();
    expect(mockStartRecording).toHaveBeenCalledOnce();
  });

  it('ignores recognized Polly echo but stops playback for actual barging-in speech', async () => {
    const responseText = "Let's begin. How can people become United States citizens?";
    mockApiClient.postSessionStart.mockResolvedValue(transcriptResponse({
      responseText,
      audioData: new ArrayBuffer(8),
      nextItemId: 'q-1',
      nextQuestion: 'How can people become United States citizens?',
    }));
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result, rerender } = renderHook(
      () => useConversation({ apiClient: mockApiClient, bargeIn: 'balanced' }),
      { wrapper }
    );

    await act(async () => {
      await result.current.startSession();
    });

    (useWhisper as any).mockReturnValue({
      currentState: 'SPECULATIVE',
      displayTranscript: "Let's begin. How can people",
      finalTranscript: '',
      isModelLoading: false,
      isVadReady: true,
      isTranscribing: false,
      startRecording: mockStartRecording,
      stopRecording: mockStopRecording,
    });
    const echoSpeechStart = (useWhisper as any).mock.calls.at(-1)[0].onSpeechStart;
    act(() => echoSpeechStart());
    rerender();
    await act(async () => new Promise(resolve => setTimeout(resolve, 250)));
    expect(mockAudioInstance.pause).not.toHaveBeenCalled();

    (useWhisper as any).mockReturnValue({
      currentState: 'SPECULATIVE',
      displayTranscript: 'Wait, can you explain that?',
      finalTranscript: '',
      isModelLoading: false,
      isVadReady: true,
      isTranscribing: false,
      startRecording: mockStartRecording,
      stopRecording: mockStopRecording,
    });
    const userSpeechStart = (useWhisper as any).mock.calls.at(-1)[0].onSpeechStart;
    act(() => userSpeechStart());
    rerender();
    await waitFor(() => expect(mockAudioInstance.pause).toHaveBeenCalledOnce());
  });

  describe('self-listening protection (F-03)', () => {
    const FIRST_TURN = "Let's begin. How can people become United States citizens?";
    const SECOND_TURN = 'That is correct. What is the supreme law of the land?';
    const ECHO_OF_FIRST_TURN = 'How can people become United States citizens';

    function whisperReturn(overrides: Record<string, unknown> = {}) {
      return {
        currentState: 'SPECULATIVE',
        displayTranscript: '',
        finalTranscript: '',
        isModelLoading: false,
        isVadReady: true,
        isTranscribing: false,
        startRecording: mockStartRecording,
        stopRecording: mockStopRecording,
        pauseVAD: vi.fn(),
        resumeVAD: vi.fn(),
        clearTranscript: vi.fn(),
        ...overrides,
      };
    }

    function latestWhisperOptions() {
      return (useWhisper as any).mock.calls.at(-1)[0] as {
        onSpeechStart: (segmentTraceId?: string) => void;
        onSegmentCommitted: (segmentTraceId: string) => void;
      };
    }

    async function startNarratedSession(responseText: string) {
      mockApiClient.postSessionStart.mockResolvedValue(transcriptResponse({
        responseText,
        audioData: new ArrayBuffer(8),
        nextItemId: 'q-1',
      }));
      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <ConversationContext.Provider value={mockContextValue}>{children}</ConversationContext.Provider>
      );
      const hook = renderHook(
        () => useConversation({ apiClient: mockApiClient, bargeIn: 'aggressive' }),
        { wrapper },
      );
      await act(async () => {
        await hook.result.current.startSession();
      });
      return hook;
    }

    /** Commit a transcript for a VAD segment, exactly as the Whisper hook reports it. */
    function commitSegment(rerender: () => void, segmentTraceId: string, transcript: string) {
      act(() => latestWhisperOptions().onSegmentCommitted(segmentTraceId));
      (useWhisper as any).mockReturnValue(whisperReturn({ finalTranscript: transcript, displayTranscript: transcript }));
      rerender();
    }

    let now = 1_000_000;
    beforeEach(() => {
      now = 1_000_000;
      vi.spyOn(Date, 'now').mockImplementation(() => now);
    });
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('does not cut its own voice for recognizer noise or silence artefacts heard during playback', async () => {
      const { rerender } = await startNarratedSession(FIRST_TURN);

      for (const noise of ['Thank you.', 'uh the and', '[BLANK_AUDIO]']) {
        (useWhisper as any).mockReturnValue(whisperReturn({ displayTranscript: noise }));
        act(() => latestWhisperOptions().onSpeechStart('seg-noise'));
        rerender();
        await act(async () => new Promise(resolve => setTimeout(resolve, 60)));
      }

      expect(mockAudioInstance.pause).not.toHaveBeenCalled();
    });

    describe('interim bubble while Polly speaks', () => {
      it('hides echo and noise instead of showing it as the learner speaking', async () => {
        const { result, rerender } = await startNarratedSession(FIRST_TURN);
        mockDispatch.mockClear();

        for (const heard of ["Let's begin. How can people", 'Thank you.']) {
          (useWhisper as any).mockReturnValue(whisperReturn({ displayTranscript: heard, currentState: 'SPECULATIVE' }));
          rerender();
          expect(result.current.interimTranscript).toBe('');
        }

        expect(mockDispatch).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'SET_INTERIM_TRANSCRIPT' }));
        expect(mockDispatch).toHaveBeenCalledWith({ type: 'CLEAR_INTERIM_TRANSCRIPT' });
      });

      it('still shows speech that could be a real interruption', async () => {
        const { result, rerender } = await startNarratedSession(FIRST_TURN);
        mockDispatch.mockClear();

        (useWhisper as any).mockReturnValue(whisperReturn({
          displayTranscript: 'Wait I already know this one', currentState: 'SPECULATIVE',
        }));
        rerender();

        expect(result.current.interimTranscript).toBe('Wait I already know this one');
        expect(mockDispatch).toHaveBeenCalledWith({
          type: 'SET_INTERIM_TRANSCRIPT', payload: 'Wait I already know this one',
        });
      });
    });

    it('does not cut its own voice for an unstable interim hypothesis of its own words', async () => {
      const { rerender } = await startNarratedSession(FIRST_TURN);

      // Native recognition streams revisable guesses; "Lit's begin" becomes
      // "Let's begin" a moment later, far sooner than a 0 ms hold can wait.
      (useWhisper as any).mockReturnValue(whisperReturn({ displayTranscript: "Lit's begin", currentState: 'SPECULATIVE' }));
      act(() => latestWhisperOptions().onSpeechStart('seg-interim'));
      rerender();
      await act(async () => new Promise(resolve => setTimeout(resolve, 60)));

      expect(mockAudioInstance.pause).not.toHaveBeenCalled();
    });

    it('cuts its voice at once for interim speech that is clearly not its own words', async () => {
      const { rerender } = await startNarratedSession(FIRST_TURN);

      (useWhisper as any).mockReturnValue(whisperReturn({ displayTranscript: 'Wait I already know this one', currentState: 'SPECULATIVE' }));
      act(() => latestWhisperOptions().onSpeechStart('seg-learner-interim'));
      rerender();

      await waitFor(() => expect(mockAudioInstance.pause).toHaveBeenCalledOnce());
    });

    it('judges verified text leniently when the browser did not apply echo cancellation', async () => {
      const { rerender } = await startNarratedSession(FIRST_TURN);

      // Verified (not interim) text that is still a garbled copy of Polly.
      (useWhisper as any).mockReturnValue(whisperReturn({
        displayTranscript: "Lit's begin", currentState: 'LISTENING', echoCancellationActive: false,
      }));
      act(() => latestWhisperOptions().onSpeechStart('seg-no-aec'));
      rerender();
      await act(async () => new Promise(resolve => setTimeout(resolve, 60)));
      expect(mockAudioInstance.pause).not.toHaveBeenCalled();

      // Same text with working echo cancellation is judged strictly and cuts in.
      (useWhisper as any).mockReturnValue(whisperReturn({
        displayTranscript: "Lit's begin", currentState: 'LISTENING', echoCancellationActive: true,
      }));
      rerender();
      await waitFor(() => expect(mockAudioInstance.pause).toHaveBeenCalledOnce());
    });

    describe('suspected interruption: pause, then confirm or resume', () => {
      // Real speech while paused: the transcript keeps changing after Polly went quiet.
      async function suspendWith(rerender: () => void, text: string) {
        (useWhisper as any).mockReturnValue(whisperReturn({ displayTranscript: text, currentState: 'SPECULATIVE' }));
        act(() => latestWhisperOptions().onSpeechStart('seg-suspect'));
        rerender();
        await waitFor(() => expect(mockAudioInstance.pause).toHaveBeenCalledOnce());
      }

      it('pauses Polly on a suspected interruption without tearing the turn down', async () => {
        const { rerender } = await startNarratedSession(FIRST_TURN);
        await suspendWith(rerender, 'Wait I already know this one');

        expect(mockDispatch).not.toHaveBeenCalledWith({ type: 'FINISH_ASSISTANT_RESPONSE' });
        expect(mockAudioInstance.onended).not.toBeNull();
      });

      it('resumes the same audio when only echo or noise follows the pause', async () => {
        const { rerender } = await startNarratedSession(FIRST_TURN);
        await suspendWith(rerender, 'Wait I already know this one');
        mockAudioInstance.play.mockClear();

        // The recognizer finishes with a hallucination: it was never the learner.
        (useWhisper as any).mockReturnValue(whisperReturn({ displayTranscript: 'Thank you.', currentState: 'LISTENING' }));
        rerender();

        await waitFor(() => expect(mockAudioInstance.play).toHaveBeenCalledOnce());
        expect(mockDispatch).not.toHaveBeenCalledWith({ type: 'FINISH_ASSISTANT_RESPONSE' });
      });

      it('resumes by itself when nothing more is heard after the pause', async () => {
        const { rerender } = await startNarratedSession(FIRST_TURN);
        await suspendWith(rerender, 'Wait I already know this one');
        mockAudioInstance.play.mockClear();
        (useWhisper as any).mockReturnValue(whisperReturn({ displayTranscript: '', currentState: 'LISTENING' }));
        rerender();

        await waitFor(() => expect(mockAudioInstance.play).toHaveBeenCalledOnce(), { timeout: 4000 });
      });

      it('ends the turn when speech carries on after the pause settled (the echo source is gone)', async () => {
        const { rerender } = await startNarratedSession(FIRST_TURN);
        await suspendWith(rerender, 'Wait I already know this one');

        now += 1000; // beyond the pause settle window
        (useWhisper as any).mockReturnValue(whisperReturn({
          displayTranscript: 'Wait I already know this one the answer is Congress', currentState: 'SPECULATIVE',
        }));
        rerender();

        await waitFor(() => expect(mockDispatch).toHaveBeenCalledWith({ type: 'FINISH_ASSISTANT_RESPONSE' }));
        expect(mockAudioInstance.play).toHaveBeenCalledTimes(1); // only the original start
      });

      it('absorbs echo-tail updates that land just after the pause', async () => {
        const { rerender } = await startNarratedSession(FIRST_TURN);
        await suspendWith(rerender, 'Wait I already know this one');

        now += 100; // pre-pause audio still draining through the recognizer
        (useWhisper as any).mockReturnValue(whisperReturn({
          displayTranscript: 'Wait I already know this one now', currentState: 'SPECULATIVE',
        }));
        rerender();
        await act(async () => new Promise(resolve => setTimeout(resolve, 60)));

        expect(mockDispatch).not.toHaveBeenCalledWith({ type: 'FINISH_ASSISTANT_RESPONSE' });
      });

      it('ends the turn when verified speech is not its own', async () => {
        const { rerender } = await startNarratedSession(FIRST_TURN);
        await suspendWith(rerender, 'Wait I already know this one');

        (useWhisper as any).mockReturnValue(whisperReturn({
          displayTranscript: 'Wait I already know this one', currentState: 'LISTENING',
        }));
        rerender();

        await waitFor(() => expect(mockDispatch).toHaveBeenCalledWith({ type: 'FINISH_ASSISTANT_RESPONSE' }));
      });

      it('never leaves a suspended turn behind when a new turn replaces it', async () => {
        mockApiClient.postTranscript.mockResolvedValue(transcriptResponse({ responseText: 'Next.' }));
        const { result, rerender } = await startNarratedSession(FIRST_TURN);
        await suspendWith(rerender, 'Wait I already know this one');
        mockAudioInstance.play.mockClear();

        await act(async () => {
          await result.current.sendTextMessage('The Constitution', 'voice');
        });
        await act(async () => new Promise(resolve => setTimeout(resolve, 2300)));

        // The old narration must not come back after its turn was replaced.
        expect(mockAudioInstance.play).not.toHaveBeenCalled();
      });

      it('falls back to a normal interruption when the browser refuses to resume', async () => {
        const { rerender } = await startNarratedSession(FIRST_TURN);
        await suspendWith(rerender, 'Wait I already know this one');
        mockAudioInstance.play.mockRejectedValueOnce(new DOMException('blocked', 'NotAllowedError'));

        (useWhisper as any).mockReturnValue(whisperReturn({ displayTranscript: 'Thank you.', currentState: 'LISTENING' }));
        rerender();

        await waitFor(() => expect(mockDispatch).toHaveBeenCalledWith({ type: 'FINISH_ASSISTANT_RESPONSE' }));
      });
    });

    it('still cuts its voice for a stop command that the recognizer punctuated', async () => {
      const { rerender } = await startNarratedSession(FIRST_TURN);

      (useWhisper as any).mockReturnValue(whisperReturn({ displayTranscript: 'Stop.' }));
      act(() => latestWhisperOptions().onSpeechStart('seg-stop'));
      rerender();

      await waitFor(() => expect(mockAudioInstance.pause).toHaveBeenCalledOnce());
    });

    it('does not answer its own voice when the echo finishes transcribing after a later speech onset', async () => {
      const { rerender } = await startNarratedSession(FIRST_TURN);

      // Echo begins during playback; the learner starts a new utterance outside it
      // before the echo's transcript is ready. The later onset must not hide the origin.
      act(() => latestWhisperOptions().onSpeechStart('seg-echo'));
      act(() => mockAudioInstance.onended?.());
      now += 3000;
      act(() => latestWhisperOptions().onSpeechStart('seg-learner'));

      commitSegment(rerender, 'seg-echo', ECHO_OF_FIRST_TURN);
      await act(async () => new Promise(resolve => setTimeout(resolve, 50)));
      expect(mockApiClient.postTranscript).not.toHaveBeenCalled();
    });

    it('treats speech that starts in the playback tail as playback-origin, and later speech as the learner', async () => {
      const { rerender } = await startNarratedSession(FIRST_TURN);
      act(() => mockAudioInstance.onended?.());

      now += 300; // Output latency: the speaker is still sounding.
      act(() => latestWhisperOptions().onSpeechStart('seg-tail'));
      commitSegment(rerender, 'seg-tail', ECHO_OF_FIRST_TURN);
      await act(async () => new Promise(resolve => setTimeout(resolve, 50)));
      expect(mockApiClient.postTranscript).not.toHaveBeenCalled();

      mockApiClient.postTranscript.mockResolvedValue(transcriptResponse({ responseText: 'I heard you.' }));
      now += 5000; // The learner repeats the question back, well after narration.
      act(() => latestWhisperOptions().onSpeechStart('seg-repeat'));
      commitSegment(rerender, 'seg-repeat', `${ECHO_OF_FIRST_TURN} and more`);
      await waitFor(() => expect(mockApiClient.postTranscript).toHaveBeenCalledOnce());
    });

    it('recognizes the previous response as echo after the next response has begun', async () => {
      mockApiClient.postTranscript.mockResolvedValue(transcriptResponse({
        responseText: SECOND_TURN,
        audioData: new ArrayBuffer(8),
        nextItemId: 'q-2',
      }));
      const { result, rerender } = await startNarratedSession(FIRST_TURN);
      act(() => latestWhisperOptions().onSpeechStart('seg-first-turn-echo'));

      await act(async () => {
        await result.current.sendTextMessage('The Constitution', 'voice');
      });
      expect(mockApiClient.postTranscript).toHaveBeenCalledTimes(1);

      // The first response's echo is committed while the second response plays.
      commitSegment(rerender, 'seg-first-turn-echo', ECHO_OF_FIRST_TURN);
      await act(async () => new Promise(resolve => setTimeout(resolve, 50)));
      expect(mockApiClient.postTranscript).toHaveBeenCalledTimes(1);
    });
  });

  it('renders a text-mode answer in full without the word typewriter and spaces the next bubble', async () => {
    mockApiClient.postTranscript.mockResolvedValue(transcriptResponse({
      responseText: 'First part.\nNext question?',
      assistantSegments: ['First part.', 'Next question?'],
    }));
    const bubbleTimes: number[] = [];
    mockDispatch.mockImplementation((action: ConversationAction) => {
      if (action.type === 'ADD_ASSISTANT_MESSAGE' || action.type === 'ADD_STANDALONE_ASSISTANT_MESSAGE') {
        bubbleTimes.push(Date.now());
      }
    });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(() => useConversation({ apiClient: mockApiClient }), { wrapper });

    await act(async () => {
      await result.current.sendTextMessage('A typed answer');
    });

    // Typing is not voice: each bubble appears whole, never as word chunks.
    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'ADD_ASSISTANT_MESSAGE',
      payload: { assistantMessageId: expect.any(String), content: 'First part.', speaker: 'officer' },
    });
    expect(mockDispatch).not.toHaveBeenCalledWith(expect.objectContaining({
      type: 'RECEIVE_ASSISTANT_CHUNK',
    }));

    await waitFor(() => {
      expect(mockDispatch).toHaveBeenCalledWith({
        type: 'ADD_STANDALONE_ASSISTANT_MESSAGE',
        payload: expect.objectContaining({ content: 'Next question?' }),
      });
    }, { timeout: 3000 });
    expect(bubbleTimes).toHaveLength(2);
    expect(bubbleTimes[1] - bubbleTimes[0]).toBeGreaterThanOrEqual(500);
    expect(mockDispatch).toHaveBeenCalledWith({ type: 'FINISH_ASSISTANT_RESPONSE' });
  });

  it('spaces each consecutive text-mode AI bubble instead of showing them at once', async () => {
    mockApiClient.postTranscript.mockResolvedValue(transcriptResponse({
      responseText: 'First part.\nSecond part.\nNext question?',
      assistantSegments: ['First part.', 'Second part.', 'Next question?'],
    }));
    const bubbleTimes: number[] = [];
    mockDispatch.mockImplementation((action: ConversationAction) => {
      if (action.type === 'ADD_ASSISTANT_MESSAGE' || action.type === 'ADD_STANDALONE_ASSISTANT_MESSAGE') {
        bubbleTimes.push(Date.now());
      }
    });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(() => useConversation({ apiClient: mockApiClient }), { wrapper });

    await act(async () => {
      await result.current.sendTextMessage('A typed answer');
    });

    expect(bubbleTimes).toHaveLength(1);
    await waitFor(() => expect(bubbleTimes).toHaveLength(3), { timeout: 5000 });
    expect(bubbleTimes[1] - bubbleTimes[0]).toBeGreaterThanOrEqual(500);
    expect(bubbleTimes[2] - bubbleTimes[1]).toBeGreaterThanOrEqual(500);
  });

  it('reveals the next-question bubble only when its turn in the Polly track arrives', async () => {
    mockContextValue.state = { ...mockContextValue.state, isSessionActive: true };
    mockAudioInstance.duration = 4;
    mockApiClient.postTranscript.mockResolvedValue(transcriptResponse({
      responseText: 'First part.\nNext question?',
      assistantSegments: ['First part.', 'Next question?'],
      audioData: new ArrayBuffer(8),
    }));
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(() => useConversation({ apiClient: mockApiClient }), { wrapper });

    await act(async () => {
      await result.current.sendTextMessage('A spoken answer', 'voice');
    });

    // At the start of the track only the reply bubble exists; the question
    // bubble must not pop up ahead of the voice.
    await act(async () => new Promise(resolve => setTimeout(resolve, 70)));
    expect(mockDispatch).not.toHaveBeenCalledWith(expect.objectContaining({
      type: 'ADD_STANDALONE_ASSISTANT_MESSAGE',
    }));

    // Jump near the end of the shared Polly track: the question bubble is
    // created now and keeps receiving word chunks for its own segment.
    mockAudioInstance.currentTime = 3.9;
    await act(async () => new Promise(resolve => setTimeout(resolve, 150)));
    const standalone = (mockDispatch.mock.calls as Array<[any]>)
      .map(([action]) => action)
      .find(action => action.type === 'ADD_STANDALONE_ASSISTANT_MESSAGE');
    expect(standalone).toBeDefined();
    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'RECEIVE_ASSISTANT_CHUNK',
      payload: { assistantMessageId: standalone.payload.assistantMessageId, content: expect.any(String) },
    });

    act(() => {
      mockAudioInstance.onended?.();
    });
  });

  it('stops Polly and settles the answer when the user types during playback', async () => {
    mockApiClient.postSessionStart.mockResolvedValue(transcriptResponse({
      responseText: 'Welcome. Tell me about your day.',
      audioData: new ArrayBuffer(8),
      nextItemId: 'q-1',
    }));
    mockApiClient.postTranscript.mockResolvedValue(transcriptResponse({
      responseText: 'Understood.',
    }));
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(() => useConversation({ apiClient: mockApiClient }), { wrapper });

    await act(async () => {
      await result.current.startSession();
    });
    expect(mockAudioInstance.play).toHaveBeenCalledOnce();

    await act(async () => {
      await result.current.sendTextMessage('Hold on, let me type this instead.');
    });

    // Text is a barge-in: audible Polly is cut and the turn settles.
    expect(mockAudioInstance.pause).toHaveBeenCalled();
    expect(mockDispatch).toHaveBeenCalledWith({ type: 'FINISH_ASSISTANT_RESPONSE' });
    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'ADD_ASSISTANT_MESSAGE',
      payload: { assistantMessageId: expect.any(String), content: 'Understood.', speaker: 'officer' },
    });
  });

  it('silences Polly when voice mode is deactivated but finishes the answer as a typewriter, then settles idle', async () => {
    mockAudioInstance.duration = 4;
    mockApiClient.postSessionStart.mockResolvedValue(transcriptResponse({
      responseText: 'One two three four five six.',
      audioData: new ArrayBuffer(8),
      nextItemId: 'q-1',
    }));
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(() => useConversation({ apiClient: mockApiClient }), { wrapper });

    await act(async () => {
      await result.current.startSession();
    });
    const dispatchedActions = (): Array<{ type: string; payload?: any }> =>
      (mockDispatch.mock.calls as Array<[any]>).map(([action]) => action);
    const chunksBeforeStop = dispatchedActions()
      .filter(action => action.type === 'RECEIVE_ASSISTANT_CHUNK').length;

    act(() => {
      result.current.stopVoiceMode();
    });

    // Mic off silences Polly immediately, without truncating the answer.
    expect(mockAudioInstance.pause).toHaveBeenCalled();
    expect(mockDispatch).not.toHaveBeenCalledWith({ type: 'FINISH_ASSISTANT_RESPONSE' });

    // The remaining words keep typing themselves out at a reading pace…
    await waitFor(() => {
      const chunksAfterStop = dispatchedActions()
        .filter(action => action.type === 'RECEIVE_ASSISTANT_CHUNK').length;
      expect(chunksAfterStop).toBeGreaterThan(chunksBeforeStop);
    }, { timeout: 2000 });

    // …and the turn settles as idle once the last word lands.
    await waitFor(() => {
      expect(mockDispatch).toHaveBeenCalledWith({ type: 'FINISH_ASSISTANT_RESPONSE' });
      expect(mockDispatch).toHaveBeenCalledWith({ type: 'SET_STATUS', payload: 'idle' });
    }, { timeout: 3000 });
  });

  it('loads recent history across sessions and paginates older pages without a session filter', async () => {
    vi.mocked(ChatPersistenceService.loadRecentMessages).mockResolvedValueOnce({
      messages: [
        { id: 'm-1', role: 'user', content: 'Hi', created_at: '2026-10-26T09:00:00.000Z' },
        { id: 'm-2', role: 'assistant', content: 'Hello', created_at: '2026-10-26T09:00:01.000Z' },
      ],
      hasMore: true,
      oldestCursor: { created_at: '2026-10-26T09:00:00.000Z', id: 'm-1' },
    } as Awaited<ReturnType<typeof ChatPersistenceService.loadRecentMessages>>);

    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-history' }),
      { wrapper: ConversationProvider }
    );

    await waitFor(() => {
      expect(ChatPersistenceService.loadRecentMessages).toHaveBeenCalledWith('user-history', 50);
      expect(result.current.conversationHistory).toHaveLength(2);
    });
    expect(ChatPersistenceService.loadRecentMessages).not.toHaveBeenCalledWith(
      'user-history', 50, expect.anything()
    );

    await act(async () => {
      await result.current.loadOlderMessages();
    });

    expect(ChatPersistenceService.loadOlderMessages).toHaveBeenCalledWith(
      'user-history',
      { created_at: '2026-10-26T09:00:00.000Z', id: 'm-1' },
      25
    );
  });

  it('cancels an in-flight text response when the user sends an interrupting message', async () => {
    let firstSignal: AbortSignal | undefined;
    mockApiClient.postTranscript
      .mockImplementationOnce((_text, _window, _session, _item, _retry, options) => {
        firstSignal = options?.signal;
        return new Promise((_resolve, reject) => {
          firstSignal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
        });
      })
      .mockResolvedValueOnce(transcriptResponse({
        responseText: 'Interruption response',
      }));

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(() => useConversation({ apiClient: mockApiClient }), { wrapper });
    let firstTurn!: Promise<boolean>;

    await act(async () => {
      firstTurn = result.current.sendTextMessage('First message');
      await Promise.resolve();
    });
    await act(async () => {
      await result.current.sendTextMessage('Please interrupt');
    });
    await act(async () => {
      await firstTurn;
    });

    expect(firstSignal?.aborted).toBe(true);
    expect(mockDispatch).toHaveBeenCalledWith(expect.objectContaining({
      type: 'REMOVE_PENDING_ASSISTANT_MESSAGE',
    }));
  });

  it('restores a per-tab conversation snapshot before remote history finishes loading', async () => {
    const cachedMessage = {
      id: 'cached-message',
      role: 'user' as const,
      content: 'Saved text answer',
      timestamp: '2026-10-08T18:00:00.000Z',
    };
    sessionStorage.setItem('immigo_conversation_user-cache_2026-10-26', JSON.stringify([cachedMessage]));
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );

    renderHook(() => useConversation({ apiClient: null, userId: 'user-cache' }), { wrapper });

    await waitFor(() => {
      expect(mockDispatch).toHaveBeenCalledWith({
        type: 'LOAD_HISTORICAL_MESSAGES',
        payload: {
          messages: [cachedMessage],
          hasMore: false,
          oldestCursor: null,
          replace: true,
        },
      });
    });
    expect(sessionStorage.getItem('immigo_conversation_user-cache_2026-10-26')).toBe(JSON.stringify([cachedMessage]));
  });

  it('replaces a warmed cache with the database page instead of duplicating it after refresh', async () => {
    const cachedUser = {
      id: 'local-user-1',
      role: 'user' as const,
      content: 'Cached answer',
      timestamp: '2026-10-26T18:00:00.000Z',
      client_message_id: 'client-1',
    };
    const cachedAssistant = {
      id: 'asst-local-1',
      role: 'assistant' as const,
      content: 'Cached reply',
      timestamp: '2026-10-26T18:00:01.000Z',
    };
    sessionStorage.setItem(
      'immigo_conversation_user-refresh_2026-10-26',
      JSON.stringify([cachedUser, cachedAssistant])
    );
    vi.mocked(ChatPersistenceService.loadRecentMessages).mockResolvedValueOnce({
      messages: [
        { id: 'db-user-1', role: 'user', content: 'Cached answer', created_at: '2026-10-26T18:00:00.050Z', client_message_id: 'client-1' },
        { id: 'db-assistant-1', role: 'assistant', content: 'Cached reply', created_at: '2026-10-26T18:00:01.050Z' },
      ],
      hasMore: false,
      oldestCursor: null,
    } as Awaited<ReturnType<typeof ChatPersistenceService.loadRecentMessages>>);

    const { result } = renderHook(
      () => useConversation({ apiClient: null, userId: 'user-refresh' }),
      { wrapper: ConversationProvider }
    );

    await waitFor(() => {
      expect(result.current.conversationHistory).toHaveLength(2);
    });

    expect(result.current.conversationHistory.map(message => message.id)).toEqual([
      'db-user-1',
      'db-assistant-1',
    ]);
  });

  it('keeps a single report marker when the cached copy is newer than the database row', async () => {
    const markerContent = '[[MOCK_EXAM_REVIEW:11111111-2222-3333-4444-555555555555]]';
    sessionStorage.setItem(
      'immigo_conversation_user-marker_2026-10-26',
      JSON.stringify([{
        id: 'asst-local-marker',
        role: 'assistant' as const,
        content: markerContent,
        timestamp: '2026-10-26T18:00:02.000Z',
        speaker: 'officer' as const,
      }])
    );
    vi.mocked(ChatPersistenceService.loadRecentMessages).mockResolvedValueOnce({
      messages: [{
        id: 'db-marker',
        role: 'assistant',
        content: markerContent,
        created_at: '2026-10-26T18:00:01.000Z',
        speaker: 'report',
      }],
      hasMore: false,
      oldestCursor: null,
    } as Awaited<ReturnType<typeof ChatPersistenceService.loadRecentMessages>>);

    const { result } = renderHook(
      () => useConversation({ apiClient: null, userId: 'user-marker' }),
      { wrapper: ConversationProvider }
    );

    await waitFor(() => {
      expect(result.current.conversationHistory).toHaveLength(1);
    });
    expect(result.current.conversationHistory[0].id).toBe('db-marker');
  });

  it('restores a report marker without signaling a live completion', async () => {
    const marker = {
      id: 'report-marker',
      session_id: 'session-cache',
      user_id: 'user-cache',
      role: 'assistant' as const,
      content: '[[MOCK_EXAM_REVIEW:11111111-2222-3333-4444-555555555555]]',
      audio_url: null,
      created_at: '2026-10-26T18:00:00.000Z',
    };
    vi.mocked(ChatPersistenceService.loadRecentMessages).mockResolvedValueOnce({
      messages: [marker],
      hasMore: false,
      oldestCursor: { created_at: marker.created_at, id: marker.id },
    });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );

    const { result } = renderHook(
      () => useConversation({ apiClient: null, userId: 'user-cache' }),
      { wrapper },
    );

    await waitFor(() => {
      expect(mockDispatch).toHaveBeenCalledWith(expect.objectContaining({
        type: 'LOAD_HISTORICAL_MESSAGES',
      }));
    });
    expect(result.current.postExamId).toBeNull();
  });

  it('fetches the daily plan only once when StrictMode double-mounts the effect', async () => {
    mockApiClient.fetchWelcomeBanner = vi.fn();
    mockApiClient.postRecommendationPlan = vi.fn().mockResolvedValue(serverPlanResponse('off'));

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <React.StrictMode>
        <ConversationContext.Provider value={mockContextValue}>
          {children}
        </ConversationContext.Provider>
      </React.StrictMode>
    );

    const { rerender } = renderHook(
      ({ timezone }: { timezone: string }) => useConversation({
        apiClient: mockApiClient,
        userId: 'user-welcome',
        accountTimezone: timezone,
      }),
      { wrapper, initialProps: { timezone: 'UTC' } },
    );

    await waitFor(() => expect(mockApiClient.postRecommendationPlan).toHaveBeenCalledTimes(1));
    rerender({ timezone: 'America/Los_Angeles' });
    expect(mockApiClient.postRecommendationPlan).toHaveBeenCalledTimes(1);
    expect(mockApiClient.postRecommendationPlan).toHaveBeenCalledWith(
      expect.objectContaining({ trigger: 'daily_first_open' }),
    );
    expect(mockApiClient.fetchWelcomeBanner).not.toHaveBeenCalled();
    expect(mockDispatch).not.toHaveBeenCalledWith(expect.objectContaining({
      type: 'ADD_ASSISTANT_MESSAGE',
      payload: expect.objectContaining({ content: 'Welcome back!' }),
    }));
  });

  it('fetches the daily plan but not a coach note when conversation history already exists', async () => {
    mockApiClient.fetchWelcomeBanner = vi.fn().mockResolvedValue({
      message: 'Welcome back today!',
      isNewUser: false,
    });
    mockApiClient.postRecommendationPlan = vi.fn().mockResolvedValue(serverPlanResponse('off'));
    mockContextValue.state = {
      ...mockContextValue.state,
      conversationHistory: [{
        id: 'yesterdays-message',
        role: 'assistant',
        content: 'Yesterday’s practice is saved.',
        timestamp: '2026-10-25T18:00:00.000Z',
      }],
    };
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );

    renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-welcome-history', accountTimezone: 'UTC' }),
      { wrapper }
    );

    await waitFor(() => expect(mockApiClient.postRecommendationPlan).toHaveBeenCalledTimes(1));
    expect(mockApiClient.postRecommendationPlan).toHaveBeenCalledWith(
      expect.objectContaining({ trigger: 'daily_first_open' }),
    );
    await waitFor(() => expect(mockApiClient.fetchWelcomeBanner).not.toHaveBeenCalled());
    expect(mockDispatch).not.toHaveBeenCalledWith(expect.objectContaining({
      type: 'ADD_ASSISTANT_MESSAGE',
      payload: expect.objectContaining({ content: 'Welcome back today!' }),
    }));
  });

  it('fetches the daily plan but not a coach note while a session is active', async () => {
    mockApiClient.fetchWelcomeBanner = vi.fn().mockResolvedValue({
      message: 'Welcome back today!',
      isNewUser: false,
    });
    mockApiClient.postRecommendationPlan = vi.fn().mockResolvedValue(serverPlanResponse('off'));
    mockContextValue.state = {
      ...mockContextValue.state,
      isSessionActive: true,
    };
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );

    renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-welcome-active', accountTimezone: 'UTC' }),
      { wrapper }
    );

    await waitFor(() => expect(mockApiClient.postRecommendationPlan).toHaveBeenCalledTimes(1));
    expect(mockApiClient.postRecommendationPlan).toHaveBeenCalledWith(
      expect.objectContaining({ trigger: 'daily_first_open' }),
    );
    expect(mockApiClient.fetchWelcomeBanner).not.toHaveBeenCalled();
    expect(mockDispatch).not.toHaveBeenCalledWith(expect.objectContaining({
      type: 'ADD_ASSISTANT_MESSAGE',
      payload: expect.objectContaining({ content: 'Welcome back today!' }),
    }));
  });

  it('fetches the daily plan but not a coach note while onboarding is not_started', async () => {
    mockApiClient.fetchWelcomeBanner = vi.fn().mockResolvedValue({
      message: 'Welcome back!', isNewUser: false,
    });
    mockApiClient.postRecommendationPlan = vi.fn().mockResolvedValue(serverPlanResponse('off'));
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );

    renderHook(() => useConversation({
      apiClient: mockApiClient,
      userId: 'user-onboard-new',
      accountTimezone: 'UTC',
      onboardingStatus: 'not_started',
      welcomeBannerSuppressed: true,
    }), { wrapper });

    await waitFor(() => expect(mockApiClient.postRecommendationPlan).toHaveBeenCalledTimes(1));
    expect(mockApiClient.fetchWelcomeBanner).not.toHaveBeenCalled();
  });

  it('fetches the daily plan but not a coach note while onboarding is in_progress', async () => {
    mockApiClient.fetchWelcomeBanner = vi.fn().mockResolvedValue({
      message: 'Welcome back!', isNewUser: false,
    });
    mockApiClient.postRecommendationPlan = vi.fn().mockResolvedValue(serverPlanResponse('off'));
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );

    renderHook(() => useConversation({
      apiClient: mockApiClient,
      userId: 'user-onboard-progress',
      accountTimezone: 'UTC',
      onboardingStatus: 'in_progress',
    }), { wrapper });

    await waitFor(() => expect(mockApiClient.postRecommendationPlan).toHaveBeenCalledTimes(1));
    expect(mockApiClient.fetchWelcomeBanner).not.toHaveBeenCalled();
  });

  it('replays a persisted skipped handoff instead of fetching the returning-user banner', async () => {
    localStorage.setItem('immigo-onboarding-handoff:user-onboard-refresh', JSON.stringify({
      mode: 'standard', skipped: true, date: '2026-10-26',
    }));
    mockApiClient.fetchWelcomeBanner = vi.fn().mockResolvedValue({
      message: 'Welcome back!', isNewUser: false,
    });
    mockApiClient.postRecommendationPlan = vi.fn().mockResolvedValue(serverPlanResponse('off'));
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );

    renderHook(() => useConversation({
      apiClient: mockApiClient,
      userId: 'user-onboard-refresh',
      accountTimezone: 'UTC',
      onboardingStatus: 'skipped',
    }), { wrapper });

    await waitFor(() => expect(mockDispatch).toHaveBeenCalledWith(expect.objectContaining({
      type: 'ADD_ASSISTANT_MESSAGE',
      payload: expect.objectContaining({
        content: expect.stringContaining("I've set you up"),
        actions: [expect.objectContaining({ kind: 'exam', examAction: 'new' })],
      }),
    })));
    expect(mockApiClient.fetchWelcomeBanner).not.toHaveBeenCalled();
    expect(localStorage.getItem('immigo-onboarding-handoff:user-onboard-refresh')).toBeNull();
    expect(mockApiClient.postRecommendationPlan).toHaveBeenCalledTimes(1);
  });

  it('posts the skipped continuation with an explicit Standard start action', async () => {
    localStorage.removeItem('immigo-onboarding-handoff:user-onboard-skip');
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );

    const { result } = renderHook(() => useConversation({
      apiClient: mockApiClient,
      userId: 'user-onboard-skip',
      accountTimezone: 'UTC',
      onboardingStatus: 'skipped',
      welcomeBannerSuppressed: true,
    }), { wrapper });

    await act(async () => {
      result.current.beginOnboardingHandoff('standard', true);
    });

    expect(mockDispatch).toHaveBeenCalledWith(expect.objectContaining({
      type: 'ADD_ASSISTANT_MESSAGE',
      payload: expect.objectContaining({
        content: expect.stringContaining("I've set you up"),
        actions: [expect.objectContaining({ kind: 'exam', examAction: 'new' })],
      }),
    }));
    expect(JSON.parse(localStorage.getItem('immigo-onboarding-handoff:user-onboard-skip') ?? '{}')).toMatchObject({
      mode: 'standard', skipped: true, date: '2026-10-26',
    });
  });

  it('suppresses the generic Standard completion handoff and clears its marker when the intro starts', async () => {
    const userId = 'user-onboard-standard';
    const markerKey = `immigo-onboarding-handoff:${userId}`;
    localStorage.removeItem(markerKey);
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );

    const { result } = renderHook(() => useConversation({
      apiClient: mockApiClient,
      userId,
      accountTimezone: 'UTC',
      onboardingStatus: 'completed',
      welcomeBannerSuppressed: true,
    }), { wrapper });

    await act(async () => {
      result.current.beginOnboardingHandoff('standard', false);
    });

    expect(mockDispatch).not.toHaveBeenCalledWith(expect.objectContaining({
      type: 'ADD_ASSISTANT_MESSAGE',
      payload: expect.objectContaining({ content: expect.stringContaining('You\'re all set') }),
    }));
    expect(JSON.parse(localStorage.getItem(markerKey) ?? '{}')).toMatchObject({
      mode: 'standard', skipped: false, date: '2026-10-26',
    });

    mockApiClient.postSessionStart.mockResolvedValue(transcriptResponse({
      responseText: 'Good morning. Choose Ready to begin.',
      examIntro: {
        kind: 'first-time',
        icebreaker: 'Good morning. My name is Officer Ruth, and I will be conducting your interview.',
        facts: '',
        rules: [],
        readyPrompt: 'Choose Ready to begin.',
      },
    }));
    await act(async () => {
      await result.current.startStandardInterview('new');
    });

    expect(localStorage.getItem(markerKey)).toBeNull();
  });

  it('queues the completion continuation for session start without posting it early', async () => {
    localStorage.removeItem('immigo-onboarding-handoff:user-onboard-done');
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );

    const { result } = renderHook(() => useConversation({
      apiClient: mockApiClient,
      userId: 'user-onboard-done',
      accountTimezone: 'UTC',
      onboardingStatus: 'completed',
      welcomeBannerSuppressed: true,
    }), { wrapper });

    await act(async () => {
      result.current.beginOnboardingHandoff('practice', false);
    });

    expect(mockDispatch).not.toHaveBeenCalledWith(expect.objectContaining({
      type: 'ADD_ASSISTANT_MESSAGE',
      payload: expect.objectContaining({ content: expect.stringContaining('You\'re all set') }),
    }));
    expect(JSON.parse(localStorage.getItem('immigo-onboarding-handoff:user-onboard-done') ?? '{}')).toMatchObject({
      mode: 'practice', skipped: false, date: '2026-10-26',
    });
  });

  it('keeps the queued completion continuation when onboarding becomes terminal', async () => {
    const userId = 'user-onboard-transition';
    localStorage.removeItem(`immigo-onboarding-handoff:${userId}`);
    mockApiClient.fetchWelcomeBanner = vi.fn().mockResolvedValue({
      message: 'Welcome back!', isNewUser: false,
    });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result, rerender } = renderHook(
      ({ status, suppressed }: { status: 'not_started' | 'completed'; suppressed: boolean }) => useConversation({
        apiClient: mockApiClient,
        userId,
        accountTimezone: 'UTC',
        onboardingStatus: status,
        welcomeBannerSuppressed: suppressed,
      }),
      {
        wrapper,
        initialProps: { status: 'not_started' as 'not_started' | 'completed', suppressed: true },
      },
    );

    await act(async () => {
      result.current.beginOnboardingHandoff('practice', false);
    });
    const continuation = expect.objectContaining({
      type: 'ADD_ASSISTANT_MESSAGE',
      payload: expect.objectContaining({ content: expect.stringContaining('You\'re all set') }),
    });
    expect(mockDispatch).not.toHaveBeenCalledWith(continuation);

    // App writes onboarding_status after the handoff is queued; the banner
    // effect must not mistake that transition for a user change and reset it.
    rerender({ status: 'completed', suppressed: false });
    await waitFor(() => expect(mockApiClient.fetchWelcomeBanner).not.toHaveBeenCalled());
    expect(mockDispatch).not.toHaveBeenCalledWith(continuation);

    vi.mocked(mockApiClient.postSessionStart).mockResolvedValue(transcriptResponse({
      responseText: "Let's practice.",
      nextItemId: 'q-1',
      nextQuestion: 'Question one?',
    }));
    await act(async () => {
      await result.current.startSession(true, false);
    });
    expect(mockDispatch).toHaveBeenCalledWith(continuation);
  });

  it('exposes an unfinished interview for the Resume card without adding a chat message', async () => {
    vi.mocked(MockExamService.getLatestInProgress).mockResolvedValue({
      id: 'exam-1',
      test_version: '2020',
      current_index: 12,
      question_ids: Array.from({ length: 20 }, (_, index) => `q-${index}`),
      correct_count: 10,
      incorrect_count: 2,
      include_english_simulation: false,
      english_stage: 'none',
    });
    mockApiClient.fetchWelcomeBanner = vi.fn();

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-exam', accountTimezone: 'UTC' }),
      { wrapper }
    );

    await waitFor(() => expect(result.current.unfinishedStandardInterview?.id).toBe('exam-1'));
    expect(MockExamService.getLatestInProgress).toHaveBeenCalledWith('user-exam');
    expect(result.current.unfinishedStandardInterview?.current_index).toBe(12);
    expect(result.current.unfinishedStandardInterview?.question_ids.length).toBe(20);
    expect(mockApiClient.fetchWelcomeBanner).not.toHaveBeenCalled();
    expect(mockDispatch).not.toHaveBeenCalledWith(expect.objectContaining({
      type: 'ADD_ASSISTANT_MESSAGE',
      payload: expect.objectContaining({ content: expect.stringContaining('8 civics questions are left') }),
    }));
  });

  it('retains the English stage needed by the Resume card', async () => {
    vi.mocked(MockExamService.getLatestInProgress).mockResolvedValue({
      id: 'exam-english',
      test_version: '2020',
      current_index: 5,
      question_ids: Array.from({ length: 20 }, (_, index) => `q-${index}`),
      correct_count: 4,
      incorrect_count: 1,
      include_english_simulation: true,
      english_stage: 'reading',
    });
    mockApiClient.fetchWelcomeBanner = vi.fn();
    mockApiClient.postRecommendationPlan = vi.fn().mockResolvedValue(serverPlanResponse('off'));
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );

    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-exam-english', accountTimezone: 'UTC' }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.unfinishedStandardInterview?.english_stage).toBe('reading'));
    expect(mockApiClient.fetchWelcomeBanner).not.toHaveBeenCalled();
  });

  it('keeps the unfinished-interview lookup error distinct from an empty lookup', async () => {
    vi.mocked(MockExamService.getLatestInProgress).mockRejectedValueOnce(new Error('Database unavailable'));
    mockApiClient.fetchWelcomeBanner = vi.fn();
    mockApiClient.postRecommendationPlan = vi.fn().mockResolvedValue(serverPlanResponse('off'));
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );

    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-exam-lookup-error', accountTimezone: 'UTC' }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.standardInterviewLookupFailed).toBe(true));
    expect(result.current.unfinishedStandardInterview).toBeNull();
    expect(mockApiClient.fetchWelcomeBanner).not.toHaveBeenCalled();
  });

  it('applies the null recommendation fallback when plan loading fails without adding chat content', async () => {
    mockApiClient.fetchWelcomeBanner = vi.fn();
    mockApiClient.postRecommendationPlan = vi.fn().mockRejectedValue(new Error('Plan unavailable'));
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );

    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-plan-error', accountTimezone: 'UTC' }),
      { wrapper },
    );

    await waitFor(() => expect(mockApiClient.postRecommendationPlan).toHaveBeenCalledTimes(1));
    expect(result.current.recommendationEngineMode).toBe('off');
    expect(result.current.recommendationPanel).toBeNull();
    expect(result.current.dailyPlanResponse).toBeNull();
    expect(mockApiClient.fetchWelcomeBanner).not.toHaveBeenCalled();
    expect(mockDispatch).not.toHaveBeenCalledWith(expect.objectContaining({
      type: 'ADD_ASSISTANT_MESSAGE',
      payload: expect.objectContaining({ content: 'Welcome back!' }),
    }));
  });

  it('exposes no resume payload for a brand-new user with no prior Standard Interview', async () => {
    // Brand-new user: no prior in-progress interview at all.
    vi.mocked(MockExamService.getLatestInProgress).mockResolvedValue(null);
    mockApiClient.fetchWelcomeBanner = vi.fn();

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-new', accountTimezone: 'UTC' }),
      { wrapper }
    );

    await waitFor(() => expect(result.current.isCheckingStandardInterview).toBe(false));
    expect(result.current.unfinishedStandardInterview).toBeNull();
    expect(mockApiClient.fetchWelcomeBanner).not.toHaveBeenCalled();
  });

  it('fetches the plan without fetching a coach note or appending a welcome message after a session starts', async () => {
    const userId = 'user-standard-banner-race';
    // The just-created Standard exam is already "in progress" at the Ready
    // gate, so the banner would otherwise offer Resume/Start on top of the
    // intro the learner is looking at.
    vi.mocked(MockExamService.getLatestInProgress).mockResolvedValue({
      id: 'exam-standard-race',
      test_version: '2020',
      current_index: 0,
      question_ids: ['q-1'],
      correct_count: 0,
      incorrect_count: 0,
      include_english_simulation: false,
      english_stage: 'none',
    });
    mockApiClient.fetchWelcomeBanner = vi.fn();
    mockApiClient.postRecommendationPlan = vi.fn().mockResolvedValue(serverPlanResponse('off'));

    const introSegment = 'Good morning. My name is Officer Ruth, and I will be conducting your interview.\n\n'
      + 'Choose Ready to begin.';
    mockApiClient.postSessionStart.mockResolvedValue(transcriptResponse({
      responseText: introSegment,
      assistantSegments: [introSegment],
      examIntro: {
        kind: 'first-time',
        icebreaker: 'Good morning. My name is Officer Ruth, and I will be conducting your interview.',
        facts: '',
        rules: [],
        readyPrompt: 'Choose Ready to begin.',
      },
    }));

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId, accountTimezone: 'UTC' }),
      { wrapper },
    );

    await waitFor(() => expect(mockApiClient.postRecommendationPlan).toHaveBeenCalledTimes(1));
    await act(async () => {
      await result.current.startStandardInterview('new');
    });

    const bannerCalls = mockDispatch.mock.calls.filter(([action]) =>
      action.type === 'ADD_ASSISTANT_MESSAGE'
      && action.payload.assistantMessageId.startsWith('banner-'),
    );
    expect(bannerCalls).toHaveLength(0);
    expect(mockApiClient.fetchWelcomeBanner).not.toHaveBeenCalled();
  });

  it('PLAN-REC-01 PR-Ia exposes the server plan without adding a recommendation chat message', async () => {
    vi.mocked(MockExamService.getLatestInProgress).mockResolvedValue(null);
    mockApiClient.fetchWelcomeBanner = vi.fn();
    mockApiClient.postRecommendationPlan = vi.fn().mockResolvedValue({
      plan: {
        engineVersion: 'reco-1.0.0',
        generatedAt: '2026-11-29T00:00:00.000Z',
        degraded: false,
        degradedReasons: [],
        primary: {
          id: 'start_mode:practice',
          type: 'start_mode',
          params: { mode: 'practice', focusCategoryIds: ['geography'], allFocusAreas: false },
          titleKey: 'recommendation.action.start_mode.practice.title',
          ctaKey: 'recommendation.action.start_mode.cta',
          reasons: [{ code: 'GOAL_LEARN', params: {} }],
        },
        secondary: [{
          id: 'take_mock_interview:',
          type: 'take_mock_interview',
          params: { includeEnglish: false },
        }],
      },
      snapshotId: 'snapshot-on-1',
      engineMode: 'on',
    });
    mockApiClient.postRecommendationEvent = vi.fn().mockResolvedValue({ recorded: true });

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-reco-on', accountTimezone: 'UTC' }),
      { wrapper },
    );

    await waitFor(() => expect(mockApiClient.postRecommendationPlan).toHaveBeenCalledWith(
      expect.objectContaining({ trigger: 'daily_first_open' }),
    ));
    await waitFor(() => expect(result.current.dailyPlanResponse?.snapshotId).toBe('snapshot-on-1'));
    expect(result.current.dailyPlanResponse?.plan.primary.id).toBe('start_mode:practice');
    expect(mockDispatch).not.toHaveBeenCalledWith(expect.objectContaining({
      type: 'ADD_ASSISTANT_MESSAGE',
      payload: expect.objectContaining({ content: expect.stringContaining('Welcome back!') }),
    }));
    expect(mockApiClient.fetchWelcomeBanner).not.toHaveBeenCalled();
    expect(mockApiClient.postRecommendationEvent).not.toHaveBeenCalled();
  });

  it('PLAN-REC-01 PR-Ib exposes validated right-panel facts only when the engine is on', async () => {
    vi.mocked(MockExamService.getLatestInProgress).mockResolvedValue(null);
    mockApiClient.fetchWelcomeBanner = vi.fn().mockResolvedValue({ message: 'Welcome back!', isNewUser: false });
    mockApiClient.postRecommendationPlan = vi.fn().mockResolvedValue(panelPlanResponse('on'));

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-reco-panel-on', accountTimezone: 'UTC' }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.recommendationPanel).toMatchObject({
      coverage: { seen: 12, mastered: 8, poolSize: 128 },
      pacing: { proposedWeeklyTarget: 25 },
      items: { 'q-1': { status: 'shaky', dueAt: null } },
      primaryAction: expect.objectContaining({ actionId: 'start_mode:practice', snapshotId: 'snapshot-on-panel' }),
    }));
  });

  it('PLAN-REC-01 PR-Ib reads the unchanged full server plan without a progress wrapper', async () => {
    vi.mocked(MockExamService.getLatestInProgress).mockResolvedValue(null);
    mockApiClient.fetchWelcomeBanner = vi.fn().mockResolvedValue({ message: 'Welcome back!', isNewUser: false });
    mockApiClient.postRecommendationPlan = vi.fn().mockResolvedValue(serverPlanResponse('on'));

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-reco-server-plan', accountTimezone: 'UTC' }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.recommendationPanel).toMatchObject({
      coverage: { seen: 12, mastered: 8, poolSize: 128 },
      pacing: { proposedWeeklyTarget: 25 },
      items: { 'q-1': { status: 'shaky', dueAt: null } },
      primaryAction: expect.objectContaining({ actionId: 'start_mode:practice', snapshotId: 'snapshot-on-server' }),
    }));
  });

  it('PLAN-REC-01 PR-Ib leaves right-panel facts absent when the engine is off', async () => {
    vi.mocked(MockExamService.getLatestInProgress).mockResolvedValue(null);
    mockApiClient.fetchWelcomeBanner = vi.fn().mockResolvedValue({ message: 'Welcome back!', isNewUser: false });
    mockApiClient.postRecommendationPlan = vi.fn().mockResolvedValue(panelPlanResponse('off'));

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-reco-panel-shadow', accountTimezone: 'UTC' }),
      { wrapper },
    );

    await waitFor(() => expect(mockApiClient.postRecommendationPlan).toHaveBeenCalled());
    expect(result.current.recommendationPanel).toBeNull();
  });

  it('T3: does not record accepted when the start fails; records once on success', async () => {
    mockApiClient.postRecommendationEvent = vi.fn().mockResolvedValue({ recorded: true });
    vi.mocked(mockApiClient.postSessionStart).mockRejectedValueOnce(new Error('start failed'));
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-reco-t3', accountTimezone: 'UTC' }),
      { wrapper },
    );

    const action = {
      kind: 'recommendation' as const,
      actionId: 'start_mode:practice',
      actionType: 'start_mode',
      params: { mode: 'practice', focusCategoryIds: ['geography'], allFocusAreas: false },
      titleKey: 'recommendation.action.start_mode.practice.title',
      ctaKey: 'recommendation.action.start_mode.cta',
      reasons: [],
      snapshotId: 'snapshot-apply-t3',
      label: 'Practice',
      variant: 'primary' as const,
    };
    await act(async () => {
      expect(await result.current.applyRecommendedAction(action)).toBe(false);
    });

    expect(mockApiClient.postSessionStart).toHaveBeenCalled();
    expect(mockApiClient.postRecommendationEvent).not.toHaveBeenCalledWith(
      expect.objectContaining({ event: 'accepted', actionId: 'start_mode:practice' }),
    );
  });

  it('PLAN-REC-01 PR-Ia applies a recommended mode action and records accepted', async () => {
    mockApiClient.postRecommendationEvent = vi.fn().mockResolvedValue({ recorded: true });
    vi.mocked(mockApiClient.postSessionStart).mockResolvedValue(transcriptResponse({
      responseText: "Let's practice.",
      nextItemId: 'q-1',
      nextQuestion: 'Question one?',
    }));
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-reco-apply', accountTimezone: 'UTC' }),
      { wrapper },
    );

    const action = {
      kind: 'recommendation' as const,
      actionId: 'start_mode:practice',
      actionType: 'start_mode',
      params: { mode: 'practice', focusCategoryIds: ['geography'], allFocusAreas: false },
      titleKey: 'recommendation.action.start_mode.practice.title',
      ctaKey: 'recommendation.action.start_mode.cta',
      reasons: [],
      snapshotId: 'snapshot-apply-1',
      label: 'Practice',
      variant: 'primary' as const,
    };
    await act(async () => {
      expect(await result.current.applyRecommendedAction(action, 'message-apply')).toBe(true);
    });

    expect(mockApiClient.postSessionStart).toHaveBeenCalled();
    const focusCall = vi.mocked(mockApiClient.postTranscript).mock.calls.find(
      ([, , , , options]) => typeof options === 'object' && options?.modeGoalResponse === true,
    );
    expect(focusCall?.[4]).toMatchObject({ focusAreaIds: ['geography'], allFocusAreas: false });
    expect(mockDispatch).toHaveBeenCalledWith({ type: 'RESOLVE_MESSAGE_ACTIONS', payload: { messageId: 'message-apply' } });
    expect(mockApiClient.postRecommendationEvent).toHaveBeenCalledWith(expect.objectContaining({
      event: 'accepted',
      actionId: 'start_mode:practice',
      snapshotId: 'snapshot-apply-1',
      surface: 'next_step_card',
    }));
  });

  it('PLAN-REC-01 PR-Ia records a dismissed recommendation and resolves its actions', async () => {
    mockApiClient.postRecommendationEvent = vi.fn().mockResolvedValue({ recorded: true });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-reco-dismiss', accountTimezone: 'UTC' }),
      { wrapper },
    );

    const action = {
      kind: 'recommendation' as const,
      actionId: 'take_mock_interview:',
      actionType: 'take_mock_interview',
      params: {},
      snapshotId: 'snapshot-dismiss-1',
      label: 'Start mock interview',
      variant: 'secondary' as const,
    };
    await act(async () => {
      await result.current.dismissRecommendedAction('message-dismiss', action);
    });

    expect(mockDispatch).toHaveBeenCalledWith({ type: 'RESOLVE_MESSAGE_ACTIONS', payload: { messageId: 'message-dismiss' } });
    expect(mockApiClient.postRecommendationEvent).toHaveBeenCalledWith(expect.objectContaining({
      event: 'dismissed',
      actionId: 'take_mock_interview:',
      snapshotId: 'snapshot-dismiss-1',
      surface: 'next_step_card',
    }));
  });

  it('surfaces and retries unfinished Standard Interview lookup failures', async () => {
    vi.mocked(MockExamService.getLatestInProgress).mockRejectedValueOnce(new Error('Database unavailable'));
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(
      () => useConversation({ apiClient: null, userId: 'user-interview-check' }),
      { wrapper }
    );

    await waitFor(() => expect(result.current.standardInterviewLookupFailed).toBe(true));
    expect(result.current.isCheckingStandardInterview).toBe(false);
    expect(result.current.hasUnfinishedStandardInterview).toBe(false);

    vi.mocked(MockExamService.getLatestInProgress).mockResolvedValueOnce(null);
    await act(async () => {
      await result.current.refreshStandardInterviewLookup();
    });

    expect(result.current.standardInterviewLookupFailed).toBe(false);
    expect(result.current.isCheckingStandardInterview).toBe(false);
  });

  it('activates voice mode without starting or resuming a mock exam', async () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-voice' }),
      { wrapper }
    );

    await act(async () => {
      await result.current.startVoiceMode();
    });

    expect(mockApiClient.postSessionStart).not.toHaveBeenCalled();
    expect(mockApiClient.postTranscript).not.toHaveBeenCalled();
    expect(mockStartRecording).toHaveBeenCalledOnce();
  });

  it('deactivates voice mode without closing the conversation or the current exam', async () => {
    mockContextValue.state = {
      ...mockContextValue.state,
      isSessionActive: true,
      sessionId: 'active-session',
    };
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-voice' }),
      { wrapper }
    );

    act(() => {
      result.current.stopVoiceMode();
    });

    expect(mockStopRecording).toHaveBeenCalledOnce();
    expect(mockApiClient.completeSession).not.toHaveBeenCalled();
    expect(ChatPersistenceService.closeSession).not.toHaveBeenCalled();
    expect(mockDispatch).not.toHaveBeenCalledWith({ type: 'END_SESSION' });
  });

  it('starts the chosen exam from the welcome card with an explicit exam action', async () => {
    mockApiClient.postSessionStart.mockResolvedValue(transcriptResponse({
      responseText: "Let's continue your Standard Interview from where you left off.\n\nQuestion one?",
      nextItemId: 'q-1',
      nextQuestion: 'Question one?',
    }));
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-exam-choice' }),
      { wrapper }
    );

    await act(async () => {
      await result.current.chooseWelcomeAction('resume', 'welcome-message');
    });

    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'RESOLVE_MESSAGE_ACTIONS',
      payload: { messageId: 'welcome-message' },
    });
    expect(mockApiClient.postSessionStart).toHaveBeenCalledWith(
      'daily-session',
      expect.objectContaining({ examAction: 'resume', simulationMode: 'standard' })
    );
  });

  it('starts a Standard Interview with its immediate response in text mode', async () => {
    const responseText = "Let's begin your Standard Interview.\n\nQuestion one?";
    mockApiClient.postSessionStart.mockResolvedValue(transcriptResponse({
      responseText,
      audioData: new ArrayBuffer(8),
      nextItemId: 'q-1',
      nextQuestion: 'Question one?',
    }));
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-text-exam' }),
      { wrapper }
    );

    await act(async () => {
      await result.current.startStandardInterview('new');
    });

    expect(mockStartRecording).not.toHaveBeenCalled();
    expect(mockAudioInstance.play).not.toHaveBeenCalled();
    expect(mockDispatch).toHaveBeenCalledWith(expect.objectContaining({
      type: 'ADD_ASSISTANT_MESSAGE',
      payload: expect.objectContaining({ content: responseText }),
    }));
  });

  it('reports the saved conversation as restored only after hydration finishes', async () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-hydration-flag' }),
      { wrapper },
    );

    // The Ready gate is read from the restored history, so callers must be able
    // to tell "not restored yet" apart from "restored, no gate".
    expect(result.current.isHistoryHydrated).toBe(false);
    await waitFor(() => expect(result.current.isHistoryHydrated).toBe(true));
  });

  it('sends the device-local hour and renders one Standard intro bubble with a persisted Ready action', async () => {
    const introSegment = 'Good afternoon. My name is Officer Ruth, and I will be conducting your interview.\n\n'
      + 'This practice interview has up to 20 civics questions. You pass with 12 correct answers. '
      + 'It ends early at 12 correct or 9 incorrect.\n\n'
      + 'The questions come from the nine USCIS civics topics.\n\n'
      + 'Choose Ready to begin.';
    mockApiClient.postSessionStart.mockResolvedValue(transcriptResponse({
      responseText: introSegment,
      assistantSegments: [introSegment],
      examRunId: 'exam-intro',
      examIntro: {
        kind: 'first-time',
        icebreaker: 'Good afternoon. My name is Officer Ruth, and I will be conducting your interview.',
        facts: 'This practice interview has up to 20 civics questions.',
        rules: ['The questions come from the nine USCIS civics topics.'],
        readyPrompt: 'Choose Ready to begin.',
      },
    }));

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-standard-intro' }),
      { wrapper },
    );

    await act(async () => {
      await result.current.startStandardInterview('new');
    });

    expect(mockApiClient.postSessionStart).toHaveBeenCalledWith(
      'daily-session',
      expect.objectContaining({ localHour: expect.any(Number) }),
    );
    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'ADD_ASSISTANT_MESSAGE',
      payload: expect.objectContaining({
        content: introSegment,
        actions: [
          { kind: 'ready', input: 'voice', label: 'Speak', ariaLabel: 'Answer by speaking', variant: 'primary' },
          { kind: 'ready', input: 'text', label: 'Type', ariaLabel: 'Answer by typing', variant: 'primary' },
        ],
      }),
    });
    const introDispatches = mockDispatch.mock.calls.filter(([action]) =>
      action.type === 'ADD_ASSISTANT_MESSAGE'
      && typeof action.payload.content === 'string'
      && action.payload.content.includes('Officer Ruth'),
    );
    expect(introDispatches).toHaveLength(1);
    await waitFor(() => expect(ChatPersistenceService.persistMessage).toHaveBeenCalledWith(
      'daily-session',
      'user-standard-intro',
      'assistant',
      introSegment,
      [
          { kind: 'ready', input: 'voice', label: 'Speak', ariaLabel: 'Answer by speaking', variant: 'primary' },
          { kind: 'ready', input: 'text', label: 'Type', ariaLabel: 'Answer by typing', variant: 'primary' },
        ],
      expect.anything(),
    ));
  });

  it('starts the Standard Interview timer after the first question, resumes elapsed time, and clears it on completion', async () => {
    vi.useFakeTimers();
    const timerKey = 'immigo_standard_interview_timer:user-clock:exam-clock';
    localStorage.removeItem(timerKey);
    mockApiClient.postSessionStart
      .mockResolvedValueOnce(transcriptResponse({
        responseText: 'Welcome. Choose Ready when you are.',
        examIntro: {
          kind: 'first-time',
          icebreaker: 'Interview introduction',
          facts: '',
          rules: [],
          readyPrompt: 'Choose Ready when you are.',
        },
        examRunId: 'exam-clock',
      }))
      .mockResolvedValueOnce(transcriptResponse({
        responseText: 'Question one?',
        nextItemId: 'q-1',
        examRunId: 'exam-clock',
      }));
    mockApiClient.postTranscript
      .mockResolvedValueOnce(transcriptResponse({
        responseText: 'Question one?',
        nextItemId: 'q-1',
        examRunId: 'exam-clock',
      }))
      .mockResolvedValueOnce(transcriptResponse({
        responseText: 'Your interview is complete.',
        examCompleted: true,
        examReviewId: 'review-clock',
      }));
    vi.mocked(MockExamService.getLatestInProgress).mockResolvedValue({
      id: 'exam-clock',
      test_version: '2020',
      current_index: 2,
      question_ids: ['q-1', 'q-2'],
      correct_count: 1,
      incorrect_count: 1,
      include_english_simulation: false,
      english_stage: 'none',
    });

    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-clock' }),
      { wrapper: ConversationProvider },
    );

    try {
      await act(async () => {
        await result.current.startStandardInterview('new', { origin: 'recommended' });
      });
      expect(result.current.standardInterviewElapsedSeconds).toBeNull();

      await act(async () => {
        await result.current.sendTextMessage('I am ready');
      });
      expect(result.current.standardInterviewElapsedSeconds).toBe(0);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(2500);
      });
      expect(result.current.standardInterviewElapsedSeconds).toBe(2);

      await act(async () => {
        await result.current.endSession();
      });
      expect(result.current.standardInterviewElapsedSeconds).toBeNull();
      expect(localStorage.getItem(timerKey)).toMatch(/"elapsedMs":\d+/);

      await act(async () => {
        await result.current.startStandardInterview('resume', { origin: 'resume' });
      });
      expect(result.current.standardInterviewElapsedSeconds).toBe(2);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1100);
      });
      expect(result.current.standardInterviewElapsedSeconds).toBe(3);

      await act(async () => {
        await result.current.sendTextMessage('My final answer');
      });
      expect(result.current.standardInterviewElapsedSeconds).toBeNull();
      expect(localStorage.getItem(timerKey)).toBeNull();
    } finally {
      cleanup();
      vi.useRealTimers();
    }
  });

  it('keeps an active voice session in voice mode when a resume decision is captured', async () => {
    vi.mocked(MockExamService.getLatestInProgress).mockResolvedValue({
      id: 'exam-1',
      test_version: '2020',
      current_index: 3,
      question_ids: ['q-1', 'q-2', 'q-3', 'q-4'],
      correct_count: 2,
      incorrect_count: 1,
      include_english_simulation: false,
      english_stage: 'none',
    });
    const responseText = "Let's continue your Standard Interview from where you left off.\n\nQuestion four?";
    // Standard Interview starts are text-only openings from the server: no audio.
    mockApiClient.postSessionStart.mockResolvedValue(transcriptResponse({
      responseText,
      audioData: new ArrayBuffer(0),
      nextItemId: 'q-4',
      nextQuestion: 'Question four?',
      examRunId: 'exam-1',
    }));
    mockApiClient.postTranscript.mockResolvedValue(transcriptResponse({
      responseText: 'Correct. Next question.',
      verdict: 'correct',
      nextItemId: 'q-5',
      nextQuestion: 'Question five?',
      examRunId: 'exam-1',
    }));
    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-voice-resume' }),
      { wrapper: ConversationProvider }
    );

    await waitFor(() => expect(result.current.hasUnfinishedStandardInterview).toBe(true));
    await act(async () => {
      await result.current.startVoiceMode();
    });
    expect(result.current.isVoiceSessionActive).toBe(true);
    mockStartRecording.mockClear();
    mockAudioInstance.play.mockClear();

    await act(async () => {
      await result.current.startStandardInterview('resume', { origin: 'resume' });
    });

    // The decision captured the mode it found: voice stays voice, the mic is
    // reopened, and the text-only opening is fully visible in the chat.
    expect(result.current.isVoiceSessionActive).toBe(true);
    expect(mockStartRecording).toHaveBeenCalled();
    expect(mockAudioInstance.play).not.toHaveBeenCalled();
    expect(result.current.conversationHistory.some(
      message => message.role === 'assistant' && message.content === responseText
    )).toBe(true);

    // The opening is done: the next spoken turn is graded as an answer rather
    // than being treated as another greeting.
    await act(async () => {
      await result.current.sendTextMessage('One hundred', 'voice');
    });
    const transcriptOptions = mockApiClient.postTranscript.mock.calls.at(-1)?.[5];
    expect(transcriptOptions).toEqual(expect.objectContaining({
      openingResponse: false,
      inputMethod: 'voice',
    }));
  });

  it('T9: user-origin new start with unfinished interview → confirmation, no start', async () => {
    vi.mocked(MockExamService.getLatestInProgress).mockResolvedValue({
      id: 'exam-unfinished',
      test_version: '2020',
      current_index: 3,
      question_ids: ['q-1', 'q-2', 'q-3', 'q-4'],
      correct_count: 2,
      incorrect_count: 1,
      include_english_simulation: false,
      english_stage: 'none',
    });
    mockApiClient.postSessionStart.mockResolvedValue(transcriptResponse({
      responseText: 'Question one?',
      nextItemId: 'q-1',
      nextQuestion: 'Question one?',
    }));
    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-t9-unfinished' }),
      { wrapper: ConversationProvider }
    );

    await waitFor(() => expect(result.current.hasUnfinishedStandardInterview).toBe(true));

    await act(async () => {
      await result.current.startStandardInterview('new', { origin: 'user' });
    });

    // Should NOT start a new interview
    expect(mockApiClient.postSessionStart).not.toHaveBeenCalled();
    expect(result.current.isVoiceSessionActive).toBe(false);
  });

  it('starts a confirmed replacement even when an unfinished interview exists', async () => {
    vi.mocked(MockExamService.getLatestInProgress).mockResolvedValue({
      id: 'exam-confirmed-replace',
      test_version: '2008',
      current_index: 3,
      question_ids: ['q-1', 'q-2', 'q-3', 'q-4'],
      correct_count: 2,
      incorrect_count: 1,
      include_english_simulation: false,
      english_stage: 'none',
    });
    mockApiClient.postSessionStart.mockResolvedValue(transcriptResponse({
      responseText: 'Question one?',
      nextItemId: 'q-1',
      nextQuestion: 'Question one?',
    }));
    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-confirmed-replace' }),
      { wrapper: ConversationProvider }
    );

    await waitFor(() => expect(result.current.hasUnfinishedStandardInterview).toBe(true));

    let started = false;
    await act(async () => {
      started = await result.current.startStandardInterview('new', {
        origin: 'user',
        confirmedReplace: true,
      });
    });

    expect(started).toBe(true);
    expect(mockApiClient.postSessionStart).toHaveBeenCalled();
  });

  it('T10: recommended-origin start with unfinished interview → no challenge, starts', async () => {
    vi.mocked(MockExamService.getLatestInProgress).mockResolvedValue({
      id: 'exam-unfinished-10',
      test_version: '2020',
      current_index: 3,
      question_ids: ['q-1', 'q-2', 'q-3', 'q-4'],
      correct_count: 2,
      incorrect_count: 1,
      include_english_simulation: false,
      english_stage: 'none',
    });
    mockApiClient.postSessionStart.mockResolvedValue(transcriptResponse({
      responseText: 'Question one?',
      nextItemId: 'q-1',
      nextQuestion: 'Question one?',
    }));
    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-t10-recommended' }),
      { wrapper: ConversationProvider }
    );

    await waitFor(() => expect(result.current.hasUnfinishedStandardInterview).toBe(true));

    await act(async () => {
      await result.current.startStandardInterview('new', { origin: 'recommended' });
    });

    // Should start despite unfinished interview
    expect(mockApiClient.postSessionStart).toHaveBeenCalled();
  });

  it('T11: resume-origin never challenged; default origin (omitted) behaves as user', async () => {
    vi.mocked(MockExamService.getLatestInProgress).mockResolvedValue({
      id: 'exam-unfinished-11',
      test_version: '2020',
      current_index: 3,
      question_ids: ['q-1', 'q-2', 'q-3', 'q-4'],
      correct_count: 2,
      incorrect_count: 1,
      include_english_simulation: false,
      english_stage: 'none',
    });
    mockApiClient.postSessionStart.mockResolvedValue(transcriptResponse({
      responseText: 'Question one?',
      nextItemId: 'q-1',
      nextQuestion: 'Question one?',
    }));
    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-t11-default' }),
      { wrapper: ConversationProvider }
    );

    await waitFor(() => expect(result.current.hasUnfinishedStandardInterview).toBe(true));

    // resume-origin: starts despite unfinished
    await act(async () => {
      await result.current.startStandardInterview('resume', { origin: 'resume' });
    });
    expect(mockApiClient.postSessionStart).toHaveBeenCalledTimes(1);

    // default origin (omitted) behaves as user: does NOT start
    await act(async () => {
      await result.current.startStandardInterview('new');
    });
    expect(mockApiClient.postSessionStart).toHaveBeenCalledTimes(1);
  });

  it('shows the full AI opening in voice mode when greeting playback fails', async () => {
    const responseText = "Let's begin your Standard Interview.\n\nQuestion one?";
    mockApiClient.postSessionStart.mockResolvedValue(transcriptResponse({
      responseText,
      audioData: new ArrayBuffer(8),
      nextItemId: 'q-1',
      nextQuestion: 'Question one?',
    }));
    mockAudioInstance.play.mockRejectedValueOnce(new Error('Unable to decode audio'));
    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-voice-audio-failure' }),
      { wrapper: ConversationProvider }
    );

    await act(async () => {
      await result.current.startVoiceMode();
      await result.current.startStandardInterview('new');
    });

    // A failed Polly turn must degrade to the complete text answer instead of
    // leaving the chat empty/truncated, and the voice session must stay live.
    await waitFor(() => {
      const assistantContent = result.current.conversationHistory
        .filter(message => message.role === 'assistant')
        .map(message => message.content)
        .join(' ');
      expect(assistantContent).toBe(responseText);
    });
    expect(result.current.appStatus).toBe('listening');
    expect(result.current.isVoiceSessionActive).toBe(true);
  });

  it('shows the AI opening after a Daily Brief server action without creating a welcome chat message', async () => {
    const responseText = "Let's begin your Standard Interview.\n\nQuestion one?";
    mockApiClient.fetchWelcomeBanner = vi.fn().mockResolvedValue({
      message: 'Welcome back!',
      isNewUser: false,
    });
    mockApiClient.postRecommendationPlan = vi.fn().mockResolvedValue({
      plan: {
        engineVersion: 'reco-1.0.0',
        generatedAt: '2026-11-29T00:00:00.000Z',
        degraded: false,
        degradedReasons: [],
        primary: {
          id: 'take_mock_interview:daily',
          type: 'take_mock_interview',
          params: { includeEnglish: false },
        },
        secondary: [],
      },
      snapshotId: 'snapshot-daily-interview',
      engineMode: 'on',
    });
    mockApiClient.postSessionStart.mockResolvedValue(transcriptResponse({
      responseText,
      audioData: new ArrayBuffer(0),
      nextItemId: 'q-1',
      nextQuestion: 'Question one?',
    }));

    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-welcome-decision' }),
      { wrapper: ConversationProvider }
    );

    await waitFor(() => expect(result.current.dailyPlanResponse?.snapshotId).toBe('snapshot-daily-interview'));
    const action = buildRecommendedActions(result.current.dailyPlanResponse, key => key)[0];

    await act(async () => {
      await result.current.applyRecommendedAction(action, undefined, 'welcome_banner');
    });

    await waitFor(() => expect(
      result.current.conversationHistory.some(message => message.content === responseText)
    ).toBe(true));
    expect(result.current.isVoiceSessionActive).toBe(false);
    expect(mockStartRecording).not.toHaveBeenCalled();
    expect(mockApiClient.fetchWelcomeBanner).not.toHaveBeenCalled();
    expect(result.current.conversationHistory.some(message => message.content.includes('Welcome back!'))).toBe(false);
  });

  it('persists new text conversation turns in the current browser tab', async () => {
    mockApiClient.postTranscript.mockResolvedValue(transcriptResponse({
      responseText: 'A saved assistant reply',
    }));
    const { result } = renderHook(
      () => useConversation({ apiClient: mockApiClient, userId: 'user-session-cache' }),
      { wrapper: ConversationProvider }
    );

    await act(async () => {
      await result.current.sendTextMessage('A saved user answer');
    });
    await waitFor(() => {
      expect(result.current.conversationHistory.map(message => message.content)).toEqual([
        'A saved user answer',
        'A saved assistant reply',
      ]);
    });
    await waitFor(() => {
      expect(JSON.parse(sessionStorage.getItem('immigo_conversation_user-session-cache_2026-10-26') ?? '[]')).toHaveLength(2);
    });
  });

  it('does not finalize an active session when the browser tab is hidden', () => {
    mockContextValue.state.isSessionActive = true;
    mockContextValue.state.sessionId = 'active-session';
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );

    renderHook(() => useConversation({ apiClient: mockApiClient }), { wrapper });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(mockApiClient.completeSession).not.toHaveBeenCalled();
  });

  it('should dispatch an atomic rollback object payload structure upon catching cloud proxy failures', async () => {
    mockContextValue.state.isSessionActive = true;

    // Inject a severe 500 internal gateway exception into the networking execution track
    const networkChaosException = new ApiError(
      'Cloud Proxy Execution Failure (Gateway Timeout Packet dropped)', 
      500, 
      { code: 'INTERNAL_ERROR' }
    );
    mockApiClient.postTranscript.mockRejectedValue(networkChaosException);

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );

    const { result } = renderHook(() => useConversation({ apiClient: mockApiClient }), { wrapper });

    await act(async () => {
      await result.current.sendTextMessage('Trigger state mutation sequence.');
    });

    // 3. FIXED: Validate compliance against our hardened object schema for history ledger rollbacks
    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'SET_STATUS',
      payload: 'error',
    });

    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'SEND_MESSAGE_FAILURE',
      payload: expect.objectContaining({
        error: expect.stringContaining('Cloud Proxy Execution Failure'),
        userMessageId: expect.stringMatching(/^user-msg-/),
        assistantMessageId: expect.stringMatching(/^asst-msg-/),
      }),
    });

    // Ensure system recovers tracking loops gracefully even when network states break down
    expect(mockStartRecording).toHaveBeenCalledTimes(1);
  });

  it('should submit a committed speech transcript to the LLM automatically', async () => {
    mockApiClient.postTranscript.mockResolvedValue(transcriptResponse({
      responseText: 'Speech response',
      audioData: new ArrayBuffer(8),
    }));
    (useWhisper as any).mockReturnValue({
      currentState: 'LISTENING',
      displayTranscript: 'What is my status?',
      finalTranscript: 'What is my status?',
      isModelLoading: false,
      isVadReady: true,
      isTranscribing: false,
      startRecording: mockStartRecording,
      stopRecording: mockStopRecording,
    });

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );

    renderHook(() => useConversation({ apiClient: mockApiClient }), { wrapper });

    await waitFor(() => {
      expect(mockApiClient.postTranscript).toHaveBeenCalledWith(
        'What is my status?',
        [],
        undefined,
        null,
        false,
        expect.objectContaining({
          headers: expect.any(Object),
          simulationMode: 'standard',
          preferredLanguage: 'en-US',
        })
      );
    });
  });

  it('keeps the ephemeral activity card out of the LLM conversation window', async () => {
    mockContextValue.state.conversationHistory = [
      {
        id: 'progress-card-1',
        role: 'assistant',
        content: "Today's activity: 10 of 10 correct (100%).",
        timestamp: '2026-10-26T09:58:00.000Z',
        presentation: 'progress',
        progress: { answered: 10, correct: 10, accuracyPct: 100 },
      },
      {
        id: 'user-msg-1',
        role: 'user',
        content: 'What is the supreme law of the land?',
        timestamp: '2026-10-26T09:59:00.000Z',
      },
    ];
    mockApiClient.postTranscript.mockResolvedValue(transcriptResponse({
      responseText: 'The Constitution. Next question?',
      nextItemId: 'q-2',
      nextQuestion: 'Next question?',
    }));

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(() => useConversation({
      apiClient: mockApiClient,
      userId: 'user-1',
      simulationMode: 'practice',
    }), { wrapper });

    await act(async () => {
      await result.current.sendTextMessage('The Constitution');
    });

    const history = mockApiClient.postTranscript.mock.calls.at(-1)?.[1];
    expect(history).toEqual([
      { role: 'user', content: 'What is the supreme law of the land?' },
    ]);
  });

  it('should submit the next speech utterance after the transcript is cleared', async () => {
    mockApiClient.postTranscript.mockResolvedValue(transcriptResponse({
      responseText: 'Speech response',
      audioData: new ArrayBuffer(8),
      nextItemId: 'q-001',
      nextQuestion: 'Practice question',
    }));

    const emptyWhisperState = {
      currentState: 'LISTENING',
      displayTranscript: '',
      finalTranscript: '',
      isModelLoading: false,
      isVadReady: true,
      isTranscribing: false,
      startRecording: mockStartRecording,
      stopRecording: mockStopRecording,
    };
    (useWhisper as any).mockReturnValue(emptyWhisperState);

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );

    const { rerender } = renderHook(() => useConversation({ apiClient: mockApiClient }), { wrapper });

    (useWhisper as any).mockReturnValue({ ...emptyWhisperState, finalTranscript: 'First question' });
    await act(async () => rerender());
    await waitFor(() => expect(mockApiClient.postTranscript).toHaveBeenCalledTimes(1));

    (useWhisper as any).mockReturnValue(emptyWhisperState);
    await act(async () => rerender());

    (useWhisper as any).mockReturnValue({ ...emptyWhisperState, finalTranscript: 'Second question' });
    await act(async () => rerender());
    await waitFor(() => expect(mockApiClient.postTranscript).toHaveBeenCalledTimes(2));

    expect(mockApiClient.postTranscript).toHaveBeenLastCalledWith(
      'Second question',
      [],
      undefined,
      'q-001',
      false,
      expect.objectContaining({
        headers: expect.any(Object),
        simulationMode: 'standard',
        preferredLanguage: 'en-US',
      })
    );
  });

  it('uses a newly selected mode and language on subsequent turns in the same session', async () => {
    mockApiClient.postTranscript.mockResolvedValue(transcriptResponse({
      responseText: 'Tutor feedback',
      nextItemId: 'q-001',
      nextQuestion: 'Question?',
    }));
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    type ModeProps = { mode: 'standard' | 'practice' | 'study' };
    const { result, rerender } = renderHook(
      ({ mode }: ModeProps) => useConversation({
        apiClient: mockApiClient,
        simulationMode: mode,
        preferredLanguage: mode === 'study' ? 'es-ES' : 'en-US',
      }),
      { wrapper, initialProps: { mode: 'standard' } }
    );

    await act(async () => result.current.sendTextMessage('First answer'));
    rerender({ mode: 'study' });
    await act(async () => result.current.sendTextMessage('Second answer'));

    expect(mockApiClient.postTranscript).toHaveBeenNthCalledWith(
      1,
      'First answer',
      [],
      undefined,
      null,
      false,
      expect.objectContaining({ simulationMode: 'standard', preferredLanguage: 'en-US' })
    );
    expect(mockApiClient.postTranscript).toHaveBeenNthCalledWith(
      2,
      'Second answer',
      [],
      undefined,
      'q-001',
      false,
      expect.objectContaining({ simulationMode: 'study', preferredLanguage: 'es-ES' })
    );
  });

  it('cleans up active playback when the session ends', async () => {
    mockContextValue.state.isSessionActive = true;
    mockApiClient.postTranscript.mockResolvedValue(transcriptResponse({
      responseText: 'Speech response',
      audioData: new ArrayBuffer(8),
    }));

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );

    const { result } = renderHook(() => useConversation({ apiClient: mockApiClient }), { wrapper });
    await act(async () => {
      await result.current.sendTextMessage('Start playback cleanup test.');
    });

    await act(async () => {
      await result.current.endSession();
    });

    expect(mockAudioInstance.pause).toHaveBeenCalledTimes(1);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-stream-url');
    expect(mockAudioInstance.onended).toBeNull();
  });

  it('parks an autoplay-blocked turn and completes it as text when the gesture retry also fails', async () => {
    mockContextValue.state.isSessionActive = true;
    const autoplayBlocked = new Error('autoplay blocked');
    autoplayBlocked.name = 'NotAllowedError';
    mockAudioInstance.play
      .mockRejectedValueOnce(autoplayBlocked)
      .mockRejectedValueOnce(autoplayBlocked);
    mockApiClient.postTranscript.mockResolvedValue(transcriptResponse({
      responseText: 'Speech response',
      audioData: new ArrayBuffer(8),
    }));

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );

    const { result } = renderHook(() => useConversation({ apiClient: mockApiClient }), { wrapper });
    await act(async () => {
      await result.current.sendTextMessage('Start rejected playback test.');
    });

    // The turn is parked awaiting a user gesture — not abandoned: the banner
    // is up and the audio URL is still held.
    await waitFor(() => expect(result.current.isAudioRetryPending).toBe(true));
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();

    // The next user gesture replays the parked audio inside the gesture; when
    // iOS blocks that too, the turn finally degrades to text-only.
    await act(async () => {
      fireEvent.pointerUp(document);
    });
    await waitFor(() => expect(result.current.isAudioRetryPending).toBe(false));
    expect(mockAudioInstance.play).toHaveBeenCalledTimes(2);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-stream-url');
    expect(mockAudioInstance.pause).toHaveBeenCalledTimes(1);
  });

  it('recovers a parked autoplay-blocked turn when the gesture replay succeeds', async () => {
    mockContextValue.state.isSessionActive = true;
    const autoplayBlocked = new Error('autoplay blocked');
    autoplayBlocked.name = 'NotAllowedError';
    mockAudioInstance.play
      .mockRejectedValueOnce(autoplayBlocked)
      .mockResolvedValueOnce(undefined);
    mockApiClient.postTranscript.mockResolvedValue(transcriptResponse({
      responseText: 'Speech response',
      audioData: new ArrayBuffer(8),
    }));

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );

    const { result } = renderHook(() => useConversation({ apiClient: mockApiClient }), { wrapper });
    await act(async () => {
      await result.current.sendTextMessage('Start parked recovery test.');
    });

    await waitFor(() => expect(result.current.isAudioRetryPending).toBe(true));

    // A real user gesture replays the parked audio inside the gesture and the
    // turn is RECOVERED — it must not degrade to text or revoke the audio.
    await act(async () => {
      fireEvent.pointerUp(document);
    });
    await waitFor(() => expect(result.current.isAudioRetryPending).toBe(false));
    expect(mockAudioInstance.play).toHaveBeenCalledTimes(2);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
  });

  it('dismisses a parked turn on session end so a later gesture cannot replay it', async () => {
    mockContextValue.state.isSessionActive = true;
    const autoplayBlocked = new Error('autoplay blocked');
    autoplayBlocked.name = 'NotAllowedError';
    mockAudioInstance.play.mockRejectedValueOnce(autoplayBlocked);
    mockApiClient.postTranscript.mockResolvedValue(transcriptResponse({
      responseText: 'Speech response',
      audioData: new ArrayBuffer(8),
    }));

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );

    const { result } = renderHook(() => useConversation({ apiClient: mockApiClient }), { wrapper });
    await act(async () => {
      await result.current.sendTextMessage('Start parked dismissal test.');
    });
    await waitFor(() => expect(result.current.isAudioRetryPending).toBe(true));

    // Barge-in / session teardown dismisses the parked turn first.
    await act(async () => {
      await result.current.endSession();
    });
    expect(result.current.isAudioRetryPending).toBe(false);

    // A stale gesture arriving after teardown must NOT resurrect playback.
    const playCallsAfterEnd = mockAudioInstance.play.mock.calls.length;
    await act(async () => {
      fireEvent.pointerUp(document);
    });
    expect(mockAudioInstance.play.mock.calls.length).toBe(playCallsAfterEnd);
  });

  it('degrades a parked turn to text when no gesture arrives before the timeout', async () => {
    vi.useFakeTimers();
    try {
      mockContextValue.state.isSessionActive = true;
      const autoplayBlocked = new Error('autoplay blocked');
      autoplayBlocked.name = 'NotAllowedError';
      mockAudioInstance.play.mockRejectedValueOnce(autoplayBlocked);
      mockApiClient.postTranscript.mockResolvedValue(transcriptResponse({
        responseText: 'Speech response',
        audioData: new ArrayBuffer(8),
      }));

      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <ConversationContext.Provider value={mockContextValue}>
          {children}
        </ConversationContext.Provider>
      );

      const { result } = renderHook(() => useConversation({ apiClient: mockApiClient }), { wrapper });
      await act(async () => {
        await result.current.sendTextMessage('Start parked timeout test.');
      });
      expect(result.current.isAudioRetryPending).toBe(true);

      // Never-worse-than-before contract: after the retry window the turn
      // falls back to the previous text-only completion.
      await act(async () => {
        vi.advanceTimersByTime(20_000);
      });
      expect(result.current.isAudioRetryPending).toBe(false);
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-stream-url');
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not park a playback failure that is not an autoplay block', async () => {
    // Desktop-shape failure: a generic media error must take the immediate
    // cleanup path, never the gesture-retry parking flow.
    mockContextValue.state.isSessionActive = true;
    mockAudioInstance.play.mockRejectedValueOnce(new Error('decode failure'));
    mockApiClient.postTranscript.mockResolvedValue(transcriptResponse({
      responseText: 'Speech response',
      audioData: new ArrayBuffer(8),
    }));

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );

    const { result } = renderHook(() => useConversation({ apiClient: mockApiClient }), { wrapper });
    await act(async () => {
      await result.current.sendTextMessage('Start non-autoplay failure test.');
    });

    expect(result.current.isAudioRetryPending).toBe(false);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-stream-url');
  });

  it('enters preparing state immediately on mode switch and reveals the intro with focus actions when transition resolves', async () => {
    let resolveTransition!: (value: TranscriptResponse) => void;
    const pendingTransition = new Promise<TranscriptResponse>((resolve) => {
      resolveTransition = resolve;
    });
    mockApiClient.postModeTransition.mockReturnValue(pendingTransition);
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(() => useConversation({
      apiClient: mockApiClient,
      userId: 'user-1',
      simulationMode: 'standard',
    }), { wrapper });
    await waitFor(() => expect(mockDispatch).toHaveBeenCalledWith({
      type: 'SET_SESSION_ID',
      payload: 'daily-session',
    }));

    let changePromise!: Promise<boolean>;
    await act(async () => {
      changePromise = result.current.changeMode('practice');
    });

    // The status becomes preparing immediately; no chat bubble is shown yet
    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'SET_STATUS',
      payload: 'preparing',
    });
    expect(mockDispatch).not.toHaveBeenCalledWith(expect.objectContaining({
      type: 'ADD_STANDALONE_ASSISTANT_MESSAGE',
    }));
    expect(mockApiClient.postModeTransition).toHaveBeenCalledWith(
      'daily-session',
      null,
      expect.objectContaining({ simulationMode: 'practice' }),
    );

    await act(async () => {
      resolveTransition(transcriptResponse({
        responseText: 'Practice Mode is ready. It asks you one civics question at a time.',
        assistantSegments: [
          'Practice Mode is ready. It asks you one civics question at a time.',
          'When you are ready, choose Ready.',
        ],
        modeGoalPending: true,
      }));
      await changePromise;
    });

    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'ADD_STANDALONE_ASSISTANT_MESSAGE',
      payload: expect.objectContaining({
        assistantMessageId: expect.stringContaining('mode-goal-'),
        content: expect.stringContaining('one civics question at a time'),
        // F8: intro bubble has no Continue/Edit focus actions — card is the only action surface
      }),
    });
    await waitFor(() => {
      expect(mockDispatch).toHaveBeenCalledWith({
        type: 'ADD_STANDALONE_ASSISTANT_MESSAGE',
        payload: expect.objectContaining({
          content: expect.stringContaining('When you are ready, choose Ready.'),
        }),
      });
      expect(mockDispatch).toHaveBeenCalledWith({
        type: 'SET_STATUS',
        payload: 'idle',
      });
    }, { timeout: 3000 });
  });

  it('shows the Practice Ready gate after a mode switch and sends modeReady when confirmed', async () => {
    mockApiClient.postModeTransition.mockResolvedValue(transcriptResponse({
      responseText: 'Practice Mode is ready. It mirrors the civics interview.',
      assistantSegments: ['Practice Mode is ready. It mirrors the civics interview.'],
      modeReadyPending: true,
    }));
    mockApiClient.postTranscript.mockResolvedValue(transcriptResponse({
      responseText: "Let's begin with this question: What is the supreme law of the land?",
      assistantSegments: ["Let's begin with this question: What is the supreme law of the land?"],
      nextItemId: 'q-first',
      nextQuestion: 'What is the supreme law of the land?',
    }));
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(() => useConversation({
      apiClient: mockApiClient,
      userId: 'user-1',
      simulationMode: 'standard',
    }), { wrapper });
    await waitFor(() => expect(mockDispatch).toHaveBeenCalledWith({
      type: 'SET_SESSION_ID',
      payload: 'daily-session',
    }));

    await act(async () => {
      await result.current.changeMode('practice');
    });

    // The intro bubble carries the explicit Ready action; no question was asked.
    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'ADD_STANDALONE_ASSISTANT_MESSAGE',
      payload: expect.objectContaining({
        content: expect.stringContaining('mirrors the civics interview'),
        actions: [
          { kind: 'ready', input: 'voice', label: 'Speak', ariaLabel: 'Answer by speaking', variant: 'primary' },
          { kind: 'ready', input: 'text', label: 'Type', ariaLabel: 'Answer by typing', variant: 'primary' },
        ],
      }),
    });
    expect(mockContextValue.state.appStatus).not.toBe('speaking');

    await act(async () => {
      await result.current.confirmReady('Ready');
    });

    const readyCall = mockApiClient.postTranscript.mock.calls.at(-1);
    expect(readyCall?.[0]).toBe('Ready');
    expect(readyCall?.[5]).toEqual(expect.objectContaining({ modeReady: true }));
    // A Ready confirmation is not a focus submission.
    expect(readyCall?.[5]).not.toEqual(expect.objectContaining({ modeGoalResponse: true }));
    await waitFor(() => expect(mockDispatch).toHaveBeenCalledWith(expect.objectContaining({
      type: 'ADD_ASSISTANT_MESSAGE',
      payload: expect.objectContaining({
        content: expect.stringContaining('What is the supreme law of the land?'),
      }),
    })));
  });

  it('restores the Ready gate from persisted history and clears it when the flag is gone', async () => {
    const readyRow = {
      id: 'ready-message',
      session_id: 'daily-session',
      user_id: 'user-ready',
      role: 'assistant' as const,
      content: 'Choose Ready when you are ready to begin.',
      audio_url: null,
      created_at: '2026-10-26T18:00:00.000Z',
      actions: [{ kind: 'ready' as const, label: 'Ready' }],
    };
    vi.mocked(ChatPersistenceService.getOrCreateDailySession).mockResolvedValue({
      id: 'daily-session',
      current_item_id: null,
      mode_goal_pending: false,
      mode_ready_pending: true,
      current_mode: 'practice',
      test_version: '2020',
      include_english_simulation: false,
      local_date: '2026-10-26',
      local_timezone: 'UTC',
    });
    vi.mocked(ChatPersistenceService.loadRecentMessages).mockResolvedValue({
      messages: [readyRow],
      hasMore: false,
      oldestCursor: null,
    } as Awaited<ReturnType<typeof ChatPersistenceService.loadRecentMessages>>);

    const first = renderHook(
      () => useConversation({ apiClient: null, userId: 'user-ready' }),
      { wrapper: ConversationProvider },
    );

    await waitFor(() => {
      expect(first.result.current.conversationHistory[0]?.actions)
        .toEqual([{ kind: 'ready', label: 'Ready' }]);
    });
    first.unmount();

    // After Ready is confirmed the server clears the flag, so a stale chat
    // history must not re-offer the button.
    vi.mocked(ChatPersistenceService.getOrCreateDailySession).mockResolvedValue({
      id: 'daily-session',
      current_item_id: 'q-first',
      mode_goal_pending: false,
      mode_ready_pending: false,
      current_mode: 'practice',
      test_version: '2020',
      include_english_simulation: false,
      local_date: '2026-10-26',
      local_timezone: 'UTC',
    });

    const second = renderHook(
      () => useConversation({ apiClient: null, userId: 'user-ready' }),
      { wrapper: ConversationProvider },
    );

    await waitFor(() => {
      expect(second.result.current.conversationHistory[0]?.content)
        .toBe('Choose Ready when you are ready to begin.');
    });
    expect(second.result.current.conversationHistory[0]?.actions).toBeUndefined();
  });

  it('keeps the Standard Ready action while the daily session is waiting at the gate', async () => {
    const introRow = {
      id: 'standard-intro-message',
      session_id: 'daily-session',
      user_id: 'user-standard-ready',
      role: 'assistant' as const,
      content: 'Good morning. Choose Ready to begin.',
      audio_url: null,
      created_at: '2026-10-26T18:00:00.000Z',
      actions: [{ kind: 'ready' as const, label: 'Ready' }],
    };
    vi.mocked(ChatPersistenceService.getOrCreateDailySession).mockResolvedValue({
      id: 'daily-session',
      current_item_id: null,
      mode_goal_pending: false,
      mode_ready_pending: false,
      current_mode: 'standard',
      test_version: '2020',
      include_english_simulation: false,
      local_date: '2026-10-26',
      local_timezone: 'UTC',
    });
    vi.mocked(ChatPersistenceService.loadRecentMessages).mockResolvedValue({
      messages: [introRow],
      hasMore: false,
      oldestCursor: null,
    } as Awaited<ReturnType<typeof ChatPersistenceService.loadRecentMessages>>);

    const first = renderHook(
      () => useConversation({ apiClient: null, userId: 'user-standard-ready' }),
      { wrapper: ConversationProvider },
    );

    await waitFor(() => {
      expect(first.result.current.conversationHistory[0]?.actions)
        .toEqual([{ kind: 'ready', label: 'Ready' }]);
    });
    first.unmount();

    // Once Ready asks the first question, the gate closes and stale Ready
    // actions must disappear from hydrated history.
    vi.mocked(ChatPersistenceService.getOrCreateDailySession).mockResolvedValue({
      id: 'daily-session',
      current_item_id: 'q-first',
      mode_goal_pending: false,
      mode_ready_pending: false,
      current_mode: 'standard',
      test_version: '2020',
      include_english_simulation: false,
      local_date: '2026-10-26',
      local_timezone: 'UTC',
    });

    const second = renderHook(
      () => useConversation({ apiClient: null, userId: 'user-standard-ready' }),
      { wrapper: ConversationProvider },
    );

    await waitFor(() => {
      expect(second.result.current.conversationHistory[0]?.content)
        .toBe('Good morning. Choose Ready to begin.');
    });
    expect(second.result.current.conversationHistory[0]?.actions).toBeUndefined();
  });

  it('voice mode switch goes preparing -> speaking with Polly -> listening', async () => {
    mockContextValue.state = { ...mockContextValue.state, isSessionActive: true, appStatus: 'listening' };
    const syntheticBuffer = new ArrayBuffer(8);
    mockApiClient.postModeTransition.mockResolvedValue(transcriptResponse({
      responseText: 'Study Mode is ready.',
      assistantSegments: ['Study Mode is ready.'],
      audioData: syntheticBuffer,
      modeGoalPending: true,
    }));
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(() => useConversation({
      apiClient: mockApiClient,
      userId: 'user-1',
      simulationMode: 'standard',
    }), { wrapper });
    await waitFor(() => expect(mockDispatch).toHaveBeenCalledWith({
      type: 'SET_SESSION_ID',
      payload: 'daily-session',
    }));

    await act(async () => {
      await result.current.changeMode('study');
    });

    expect(mockDispatch).toHaveBeenCalledWith({ type: 'SET_STATUS', payload: 'preparing' });
    expect(mockDispatch).toHaveBeenCalledWith({ type: 'SET_STATUS', payload: 'speaking' });
    expect(mockAudioInstance.play).toHaveBeenCalled();

    await act(async () => {
      mockAudioInstance.onended?.();
    });
    expect(mockDispatch).toHaveBeenCalledWith({ type: 'FINISH_ASSISTANT_RESPONSE' });
    expect(mockStartRecording).toHaveBeenCalled();
  });

  it('latest-wins: rapid mode switches discard superseded transitions', async () => {
    let resolveFirst!: (value: TranscriptResponse) => void;
    let resolveSecond!: (value: TranscriptResponse) => void;
    const firstPromise = new Promise<TranscriptResponse>(res => { resolveFirst = res; });
    const secondPromise = new Promise<TranscriptResponse>(res => { resolveSecond = res; });

    mockApiClient.postModeTransition
      .mockReturnValueOnce(firstPromise)
      .mockReturnValueOnce(secondPromise);

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(() => useConversation({
      apiClient: mockApiClient,
      userId: 'user-1',
      simulationMode: 'standard',
    }), { wrapper });
    await waitFor(() => expect(mockDispatch).toHaveBeenCalledWith({
      type: 'SET_SESSION_ID',
      payload: 'daily-session',
    }));

    let firstChange!: Promise<boolean>;
    let secondChange!: Promise<boolean>;
    await act(async () => {
      firstChange = result.current.changeMode('practice');
      secondChange = result.current.changeMode('study');
    });

    // Resolve first (superseded)
    await act(async () => {
      resolveFirst(transcriptResponse({
        responseText: 'Practice Mode is ready.',
        assistantSegments: ['Practice Mode is ready.'],
      }));
      await firstChange;
    });

    // First response was NOT added to chat
    expect(mockDispatch).not.toHaveBeenCalledWith(expect.objectContaining({
      type: 'ADD_STANDALONE_ASSISTANT_MESSAGE',
      payload: expect.objectContaining({ content: 'Practice Mode is ready.' }),
    }));

    // Resolve second (latest)
    await act(async () => {
      resolveSecond(transcriptResponse({
        responseText: 'Study Mode is ready.',
        assistantSegments: ['Study Mode is ready.'],
      }));
      await secondChange;
    });

    // Second response WAS added to chat
    expect(mockDispatch).toHaveBeenCalledWith(expect.objectContaining({
      type: 'ADD_STANDALONE_ASSISTANT_MESSAGE',
      payload: expect.objectContaining({ content: 'Study Mode is ready.' }),
    }));
  });

  it('holds the transition response on mobile until chat is visible', async () => {
    mockApiClient.postModeTransition.mockResolvedValue(transcriptResponse({
      responseText: 'Practice Mode is ready.',
      assistantSegments: ['Practice Mode is ready.'],
      modeGoalPending: false,
    }));

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result, rerender } = renderHook(
      (props: { isChatVisible?: boolean }) => useConversation({
        apiClient: mockApiClient,
        userId: 'user-1',
        simulationMode: 'standard',
        isChatVisible: props.isChatVisible,
      }),
      { wrapper, initialProps: { isChatVisible: false } },
    );
    await waitFor(() => expect(mockDispatch).toHaveBeenCalledWith({
      type: 'SET_SESSION_ID',
      payload: 'daily-session',
    }));

    await act(async () => {
      await result.current.changeMode('practice');
    });

    // While chat is hidden, response is not yet added to chat
    expect(mockDispatch).not.toHaveBeenCalledWith(expect.objectContaining({
      type: 'ADD_STANDALONE_ASSISTANT_MESSAGE',
      payload: expect.objectContaining({ content: 'Practice Mode is ready.' }),
    }));

    // When chat becomes visible:
    rerender({ isChatVisible: true });

    expect(mockDispatch).toHaveBeenCalledWith(expect.objectContaining({
      type: 'ADD_STANDALONE_ASSISTANT_MESSAGE',
      payload: expect.objectContaining({ content: 'Practice Mode is ready.' }),
    }));
  });

  it('sets transitionError and keeps the selected mode on transition failure', async () => {
    mockApiClient.postModeTransition.mockRejectedValue(new Error('Network error'));
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(() => useConversation({
      apiClient: mockApiClient,
      userId: 'user-1',
      simulationMode: 'standard',
    }), { wrapper });
    await waitFor(() => expect(mockDispatch).toHaveBeenCalledWith({
      type: 'SET_SESSION_ID',
      payload: 'daily-session',
    }));

    let outcome!: boolean;
    await act(async () => {
      outcome = await result.current.changeMode('practice');
    });

    expect(outcome).toBe(false);
    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'SET_STATUS',
      payload: 'idle',
    });
    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'SET_TRANSITION_ERROR',
      payload: expect.stringContaining('Switching failed'),
    });
    expect(mockDispatch).not.toHaveBeenCalledWith(expect.objectContaining({
      type: 'ADD_STANDALONE_ASSISTANT_MESSAGE',
    }));
  });

  it('continues with the stored focus from the intro bubble without transcript text', async () => {
    mockApiClient.postModeTransition.mockResolvedValue(transcriptResponse({
      responseText: 'Practice Mode is ready.',
      assistantSegments: ['Practice Mode is ready.'],
      modeGoalPending: true,
    }));
    mockApiClient.postTranscript.mockResolvedValue(transcriptResponse({
      responseText: 'Great. We will use Geography in Practice Mode.',
      assistantSegments: ['Great. We will use Geography in Practice Mode.'],
      nextItemId: 'q-geo',
      nextQuestion: 'What is the capital of the United States?',
      modeGoalPending: false,
    }));
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(() => useConversation({
      apiClient: mockApiClient,
      userId: 'user-1',
      simulationMode: 'standard',
    }), { wrapper });
    await waitFor(() => expect(mockDispatch).toHaveBeenCalledWith({
      type: 'SET_SESSION_ID',
      payload: 'daily-session',
    }));

    await act(async () => {
      await result.current.changeMode('practice');
    });
    const introDispatch = mockDispatch.mock.calls
      .map(([action]) => action)
      .find((action): action is StandaloneAssistantAction =>
        action.type === 'ADD_STANDALONE_ASSISTANT_MESSAGE'
        && action.payload.content.includes('Practice Mode is ready'));
    expect(introDispatch).toBeDefined();
    // F8: intro bubble has no Continue/Edit focus actions
    expect(introDispatch!.payload.actions).toBeUndefined();

    let continued = false;
    await act(async () => {
      continued = await result.current.confirmModeFocus();
    });
    // F8: confirmModeFocus is a no-op — focus confirmation lives on the post-report card
    expect(continued).toBe(false);
  });

  it('exports the loaded conversation with speaker labels, no session id, and a partial-history note', async () => {
    const captured: string[] = [];
    const NativeBlob = globalThis.Blob;
    vi.stubGlobal('Blob', class extends NativeBlob {
      constructor(parts: BlobPart[], options?: BlobPropertyBag) {
        super(parts, options);
        captured.push(parts.map(part => (typeof part === 'string' ? part : '')).join(''));
      }
    });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    mockContextValue.state = {
      ...mockContextValue.state,
      sessionId: 'daily-session',
      sessionTime: 125,
      hasMoreHistory: true,
      conversationHistory: [
        { id: 'u1', role: 'user', content: 'What is the supreme law?', timestamp: '2026-11-14T15:00:00.000Z' },
        {
          id: 'a1',
          role: 'assistant',
          content: 'The Constitution is the supreme law.',
          timestamp: '2026-11-14T15:01:00.000Z',
          speaker: 'practice_coach',
        },
        {
          id: 'progress-card-1',
          role: 'assistant',
          content: "Today's activity: 10 of 10 correct (100%).",
          timestamp: '2026-11-14T15:02:00.000Z',
          presentation: 'progress',
        },
      ],
    };
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ConversationContext.Provider value={mockContextValue}>
        {children}
      </ConversationContext.Provider>
    );
    const { result } = renderHook(() => useConversation({
      apiClient: mockApiClient,
      userId: 'user-1',
    }), { wrapper });

    await act(async () => {
      result.current.downloadTranscript();
      // Let the deferred object-URL revoke run while the URL stub is installed.
      await new Promise(resolve => setTimeout(resolve, 0));
    });
    const text = captured.at(-1) ?? '';

    expect(text).not.toMatch(/session id/i);
    expect(text).not.toContain('daily-session');
    expect(text).toContain('Practice Coach:');
    expect(text).toContain('Only the most recent portion');
    expect(text).not.toContain("Today's activity");
    clickSpy.mockRestore();
  });
});
