// amplify/functions/transcript/turn/types.ts
// Self-contained runtime types for the TurnInterpreter + TurnPolicy.

export interface CivicsItem {
  id: string;
  number?: number;
  edition?: string;
  question: string;
  kind: 'static' | 'dynamic';
  /** Lenient answers used by grading; may include variants the official list omits. */
  acceptableAnswers: string[];
  /** Official USCIS wording shown in Study mode. Empty for dynamic items. */
  officialAnswers?: string[];
  asterisk?: boolean;
  studyCategoryId?: string;
  /** Fine-grained topic cluster for diversity suppression. Populated in the bank JSON. */
  topicCluster?: string;
}

export type Intent =
  | 'answer' | 'explain' | 'assist' | 'affirmation'
  | 'smalltalk' | 'off_topic' | 'manipulation' | 'unclear'
  | 'repeat' | 'hint' | 'legal_advice' | 'english_retry';

export type SimulationMode = 'standard' | 'practice' | 'study';
export type TestVersion = '2008' | '2020';

export interface ConversationTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface ProposedGrade {
  verdict: 'correct' | 'incorrect' | 'partial';
  matchedAnswer: string | null;
}

export interface TurnInterpretation {
  intent: Intent;
  targetItemId: string | null;
  grade: ProposedGrade | null;
  reply: string;
  notes?: string;
}

export interface TurnContext {
  askedItem: CivicsItem;
  recentTurns?: ConversationTurn[];
  preferredLanguage?: string;
  userFirstName?: string;
  simulationMode?: SimulationMode;
  isConfirmationRetry?: boolean;
}

export interface SessionStartContext {
  userUtterance: string;
  isFirstSessionToday: boolean;
  /** Days since the user's most recent PRIOR session (before today); null = no prior session (new learner). */
  daysSinceLastSession?: number | null;
  progressReportMarkdown?: string | null;
  firstQuestion: CivicsItem;
  preferredLanguage?: string;
  userFirstName?: string;
}

/**
 * Context for the on-screen (TEXT ONLY, never spoken) welcome banner shown
 * when the app loads — independent of starting a practice session. Exactly
 * two cases: a brand-new user (zero graded answers, ever) gets a generic
 * welcome + purpose + encouragement; a returning user (any subsequent visit,
 * same day or not) gets a summary of their lifetime achievement + a
 * suggested focus for this session + encouragement.
 */
/** F-17 PLAN-REC-01 PR-14b: rendered plan facts the model may phrase, not choose. */
export interface EngineNextStep {
  title: string;
  reason: string;
  sentence: string;
  validatorToken: string;
  fallback: string;
}

export interface EngineFocusSuggestion {
  categoryIds: string[];
  all: boolean;
}

export interface EnginePlanFacts {
  nextStep: EngineNextStep;
  focus: EngineFocusSuggestion;
}

export interface WelcomeBannerContext {
  isNewUser: boolean;
  /**
   * True when this is the first time the user has opened the app today
   * (no prior session recorded for today's local date). False when the
   * user has already had a session today and is returning for another round.
   * Always true for new users (isNewUser = true).
   */
  isFirstVisitToday: boolean;
  /** Present only in engine `on` mode; the model phrases these facts, never picks them. */
  nextStep?: EngineNextStep;
  /** Lifetime totals across all sessions, not just one session. Ignored when isNewUser. */
  lifetimeStats?: {
    answered: number;
    correct: number;
    accuracyPct: number;
    /** Question TEXT (not ids) for a few recently-missed items, to suggest a focus area. */
    recentlyMissedQuestions: string[];
  };
  userFirstName?: string;
  preferredLanguage?: string;
}

// ReplyKind and TurnOutcome are defined in turn-policy.ts.
