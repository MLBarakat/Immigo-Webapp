import type React from 'react';
import { createContext } from 'react';
import type { MessageSpeaker } from '../types/persistence';

// Synchronized directly with the Authoritative FSM state machine targets
// 'connecting' = a session is being set up and the microphone has not been
// confirmed yet. It renders as idle: mic consent/permission prompts must never
// look like "Thinking", and the pill must not claim to listen before capture
// actually runs.
export type AppStatus = 'idle' | 'connecting' | 'listening' | 'processing' | 'speaking' | 'error' | 'preparing';
export type SimulationMode = 'standard' | 'practice' | 'study';
export type TestVersion = '2008' | '2020';
/** Committed civics verdict rendered as a badge next to the feedback bubble. */
export type MessageVerdict = 'correct' | 'incorrect' | 'partial';

export type MessageAction =
  | {
    kind: 'exam';
    examAction: 'new' | 'resume';
    label: string;
    variant?: 'primary' | 'secondary';
  }
  | {
    kind: 'ready';
    label: string;
    variant?: 'primary' | 'secondary';
    /**
     * How the learner chose to answer. Speak starts voice mode and Type keeps
     * text. Absent on older saved messages, which behave as Type.
     */
    input?: 'voice' | 'text';
    /** Accessible name when it differs from the visible label. */
    ariaLabel?: string;
  }
  | {
    kind: 'learn';
    /** The recommended Learning Mode. */
    mode: SimulationMode;
    /** Focus category ids to apply (empty when All focus areas). */
    focusIds: string[];
    /** Whether All focus areas is selected. */
    allFocusAreas: boolean;
    label: string;
    variant?: 'primary' | 'secondary';
  }
  | {
    /** Opens the Interview Report; attached to the last feedback bubble of a finished interview. */
    kind: 'examReview';
    examId: string;
    label: string;
    variant?: 'primary' | 'secondary';
  }
  | {
    kind: 'mode';
    /** The Learning Mode the onboarding handed off into. */
    mode: SimulationMode;
    label: string;
    variant?: 'primary' | 'secondary';
  }
  | {
    /** D4c: English reading/writing stage action rendered on the task message. */
    kind: 'english';
    /** The English section the action applies to. */
    section: 'reading' | 'writing';
    /** The action the learner chose. */
    action: 'startVoice' | 'switchToTyping' | 'skip';
    label: string;
    variant?: 'primary' | 'secondary';
  }
  | {
    /** F-17 PLAN-REC-01 PR-Ia: a server-owned recommendation action. */
    kind: 'recommendation';
    /** Stable action id from the plan; used verbatim for recommendation events. */
    actionId: string;
    actionType: string;
    params: Record<string, unknown>;
    titleKey?: string;
    ctaKey?: string;
    reasons?: readonly { code: string; params: Record<string, unknown> }[];
    /** Plan snapshot that owns the action; null when the server did not persist one. */
    snapshotId: string | null;
    label: string;
    variant?: 'primary' | 'secondary';
  };
/** D4c: a one-tap action on an English reading/writing task message. */
export type EnglishStageAction = Extract<MessageAction, { kind: 'english' }>;

export type RecommendationMessageAction = Extract<MessageAction, { kind: 'recommendation' }>;

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  /** Speaker attribution used by transcript export (F6). */
  speaker?: MessageSpeaker;
  /** Optional in-chat actions rendered with the message (e.g. welcome choices). */
  actions?: readonly MessageAction[];
  /** Optional visual treatment. Progress cards are silent and ephemeral. */
  presentation?: 'progress';
  /** Recorded daily facts that back a progress card. Never persisted. */
  progress?: MessageProgress;
  /** Committed verdict for the feedback bubble (F19). Never persisted. */
  verdict?: MessageVerdict;
  /** Client-generated message ID for idempotent dedupe on hydration (F-07). */
  client_message_id?: string;
}

export interface MessageProgress {
  answered: number;
  correct: number;
  accuracyPct: number;
}

export interface LiveSessionStats {
  answered: number;
  correct: number;
  incorrect: number;
  partial: number;
  accuracyPct: number;
  missedItemIds: string[];
}

export interface ConversationState {
  conversationHistory: readonly Message[];
  appStatus: AppStatus;
  isSessionActive: boolean;
  sessionTime: number;
  errorMessage: string | null;
  transcript: string;
  interimTranscript: string; // Used exclusively as an interim text holder
  currentLanguageCode: string;
  assistantMessageId: string | null;
  sessionId: string | null;
  hasMoreHistory: boolean;
  oldestMessageCursor: { created_at: string; id: string } | null;
  /** Free, real-time stats computed from graded_answers — not the expensive
   * LLM-generated narrative report. Null until the first answer this session. */
  liveStats: LiveSessionStats | null;
  transitionError: string | null;
}

export type ConversationAction =
  | { type: 'START_SESSION' }
  | { type: 'END_SESSION' }
  | { type: 'SET_TRANSCRIPT'; payload: string }
  | { type: 'SET_INTERIM_TRANSCRIPT'; payload: string }
  | { type: 'CLEAR_INTERIM_TRANSCRIPT' }
  | { type: 'CLEAR_CONVERSATION' }
  | { type: 'TICK_SESSION_TIMER' }
  | { type: 'SET_LANGUAGE'; payload: string }
  | { type: 'SEND_MESSAGE_START'; payload: { userMessage: Message; assistantMessageId: string } }
  | { type: 'RECEIVE_ASSISTANT_CHUNK'; payload: { content: string; assistantMessageId?: string } }
  | { type: 'FINISH_ASSISTANT_RESPONSE' }
  | { type: 'SEND_MESSAGE_FAILURE'; payload: { error: string; userMessageId: string; assistantMessageId: string } }
  | { type: 'SEND_MESSAGE_ROLLBACK'; payload: { userMessageId: string; assistantMessageId: string } }
  | { type: 'REMOVE_PENDING_ASSISTANT_MESSAGE'; payload: { assistantMessageId: string } }
  | { type: 'SET_STATUS'; payload: AppStatus }
  | { type: 'CLEAR_ERROR' }
  | { type: 'SET_SESSION_ID'; payload: string | null }
  | { type: 'LOAD_HISTORICAL_MESSAGES'; payload: { messages: Message[]; hasMore: boolean; oldestCursor: { created_at: string; id: string } | null; replace?: boolean } }
  | { type: 'SET_LIVE_STATS'; payload: LiveSessionStats | null }
  | { type: 'ADD_ASSISTANT_MESSAGE'; payload: { assistantMessageId: string; content: string; actions?: readonly MessageAction[]; verdict?: MessageVerdict; speaker?: MessageSpeaker } }
  | {
    type: 'ADD_STANDALONE_ASSISTANT_MESSAGE';
    payload: {
      assistantMessageId: string;
      content: string;
      actions?: readonly MessageAction[];
      presentation?: 'progress';
      progress?: MessageProgress;
      verdict?: MessageVerdict;
      speaker?: MessageSpeaker;
    };
  }
  | { type: 'UPDATE_ASSISTANT_MESSAGE'; payload: { messageId: string; content: string; actions?: readonly MessageAction[] } }
  | { type: 'SET_MESSAGE_VERDICT'; payload: { messageId: string; verdict: MessageVerdict } }
  | { type: 'RESOLVE_MESSAGE_ACTIONS'; payload: { messageId?: string } }
  | { type: 'SET_TRANSITION_ERROR'; payload: string }
  | { type: 'CLEAR_TRANSITION_ERROR' };

export const initialState: ConversationState = {
  conversationHistory: [],
  appStatus: 'idle',
  isSessionActive: false,
  sessionTime: 0,
  errorMessage: null,
  transcript: '',
  interimTranscript: '',
  currentLanguageCode: 'en-US',
  assistantMessageId: null,
  sessionId: null,
  hasMoreHistory: false,
  oldestMessageCursor: null,
  liveStats: null,
  transitionError: null,
};

export const conversationReducer = (state: ConversationState, action: ConversationAction): ConversationState => {
  switch (action.type) {
    case 'START_SESSION':
      // 'listening' is microphone-gated: starting a session must not advertise
      // listening before the mic has actually been acquired (see
      // useConversation.startListeningWithMicGate). 'connecting' renders as
      // idle so a consent/permission prompt never looks like "Thinking".
      return { 
        ...state, 
        isSessionActive: true, 
        sessionTime: 0, 
        appStatus: 'connecting', 
        errorMessage: null, 
        interimTranscript: '',
        liveStats: null
      };

    case 'END_SESSION':
      return { 
        ...state, 
        isSessionActive: false, 
        appStatus: 'idle', 
        interimTranscript: '',
      };

    case 'SET_LIVE_STATS':
      return { ...state, liveStats: action.payload };

    case 'ADD_ASSISTANT_MESSAGE': {
      // Add the assistant bubble only after its first content is ready. System
      // messages have no paired user turn, and normal responses must not show
      // an empty placeholder while the server is still generating them.
      const message: Message = {
        id: action.payload.assistantMessageId,
        role: 'assistant',
        content: action.payload.content,
        timestamp: new Date().toISOString(),
        ...(action.payload.actions?.length ? { actions: action.payload.actions } : {}),
        ...(action.payload.verdict ? { verdict: action.payload.verdict } : {}),
        ...(action.payload.speaker ? { speaker: action.payload.speaker } : {}),
      };
      return {
        ...state,
        conversationHistory: [...state.conversationHistory, message],
        assistantMessageId: action.payload.assistantMessageId,
      };
    }

    case 'ADD_STANDALONE_ASSISTANT_MESSAGE': {
      const message: Message = {
        id: action.payload.assistantMessageId,
        role: 'assistant',
        content: action.payload.content,
        timestamp: new Date().toISOString(),
        ...(action.payload.actions?.length ? { actions: action.payload.actions } : {}),
        ...(action.payload.presentation ? { presentation: action.payload.presentation } : {}),
        ...(action.payload.progress ? { progress: action.payload.progress } : {}),
        ...(action.payload.verdict ? { verdict: action.payload.verdict } : {}),
        ...(action.payload.speaker ? { speaker: action.payload.speaker } : {}),
      };
      return { ...state, conversationHistory: [...state.conversationHistory, message] };
    }

    case 'SET_TRANSCRIPT':
      return { ...state, transcript: action.payload, appStatus: 'listening' };

    case 'CLEAR_INTERIM_TRANSCRIPT':
      return state.interimTranscript ? { ...state, interimTranscript: '' } : state;

    case 'SET_INTERIM_TRANSCRIPT':
      return action.payload.trim()
        ? { ...state, interimTranscript: action.payload }
        : state;

    case 'SET_STATUS':
      return { ...state, appStatus: action.payload };

    case 'CLEAR_CONVERSATION':
      return {
        ...state,
        conversationHistory: [],
        interimTranscript: '',
        oldestMessageCursor: null,
        hasMoreHistory: false,
        liveStats: null,
        sessionId: null,
        sessionTime: 0,
        isSessionActive: false,
        appStatus: 'idle',
      };

    case 'TICK_SESSION_TIMER':
      return { ...state, sessionTime: state.isSessionActive ? state.sessionTime + 1 : 0 };

    case 'SET_LANGUAGE':
      return { ...state, currentLanguageCode: action.payload };

    case 'SET_SESSION_ID':
      return { ...state, sessionId: action.payload };

    case 'LOAD_HISTORICAL_MESSAGES': {
      const { messages: newMessages, hasMore, oldestCursor, replace } = action.payload;
      return {
        ...state,
        conversationHistory: replace ? newMessages : [...newMessages, ...state.conversationHistory],
        hasMoreHistory: hasMore,
        oldestMessageCursor: oldestCursor || state.oldestMessageCursor,
      };
    }

    case 'SEND_MESSAGE_START': {
      return {
        ...state,
        appStatus: 'processing',
        transcript: '',
        interimTranscript: '', // Clear speculative holder on prompt dispatch
        errorMessage: null,
        conversationHistory: [
          ...state.conversationHistory.map(msg => msg.actions ? { ...msg, actions: undefined } : msg),
          action.payload.userMessage,
        ],
        assistantMessageId: action.payload.assistantMessageId,
      };
    }

    case 'UPDATE_ASSISTANT_MESSAGE':
      return {
        ...state,
        conversationHistory: state.conversationHistory.map(msg =>
          msg.id === action.payload.messageId
            ? {
                ...msg,
                content: action.payload.content,
                ...(action.payload.actions ? { actions: action.payload.actions } : { actions: undefined }),
              }
            : msg
        ),
      };

    case 'SET_MESSAGE_VERDICT':
      return {
        ...state,
        conversationHistory: state.conversationHistory.map(msg =>
          msg.id === action.payload.messageId ? { ...msg, verdict: action.payload.verdict } : msg
        ),
      };

    case 'RESOLVE_MESSAGE_ACTIONS':
      return {
        ...state,
        conversationHistory: state.conversationHistory.map(msg => {
          if (!msg.actions) return msg;
          if (action.payload.messageId && msg.id !== action.payload.messageId) return msg;
          return { ...msg, actions: undefined };
        }),
      };

    case 'RECEIVE_ASSISTANT_CHUNK': {
      const targetId = action.payload.assistantMessageId ?? state.assistantMessageId;
      if (!targetId) return state;
      return {
        ...state,
        appStatus: 'speaking',
        conversationHistory: state.conversationHistory.map(msg =>
          msg.id === targetId ? { ...msg, content: msg.content + action.payload.content } : msg
        ),
      };
    }

    case 'FINISH_ASSISTANT_RESPONSE':
      return {
        ...state,
        appStatus: state.isSessionActive ? 'listening' : 'idle',
        assistantMessageId: null,
      };

    case 'SEND_MESSAGE_FAILURE':
      // FIXED: Perform an atomic array filter on error to eradicate UI ghost messages
      return {
        ...state,
        appStatus: 'error',
        errorMessage: action.payload.error,
        assistantMessageId: null,
        conversationHistory: state.conversationHistory.filter(
          msg => msg.id !== action.payload.userMessageId && msg.id !== action.payload.assistantMessageId
        ),
      };

    case 'SEND_MESSAGE_ROLLBACK':
      return {
        ...state,
        conversationHistory: state.conversationHistory.filter(
          msg => msg.id !== action.payload.userMessageId && msg.id !== action.payload.assistantMessageId
        ),
      };

    case 'REMOVE_PENDING_ASSISTANT_MESSAGE':
      return {
        ...state,
        conversationHistory: state.conversationHistory.filter(
          msg => msg.id !== action.payload.assistantMessageId
        ),
      };

    case 'CLEAR_ERROR':
      return { ...state, errorMessage: null, appStatus: 'idle' };

    case 'SET_TRANSITION_ERROR':
      return { ...state, transitionError: action.payload };

    case 'CLEAR_TRANSITION_ERROR':
      return { ...state, transitionError: null };

    default:
      return state;
  }
};

export interface ConversationContextType {
  state: ConversationState;
  dispatch: React.Dispatch<ConversationAction>;
}

export const ConversationContext = createContext<ConversationContextType | undefined>(undefined);
