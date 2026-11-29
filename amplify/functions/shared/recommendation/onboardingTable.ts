// F-17 PLAN-REC-01 PR-07: day-zero mode decision table (§5.12.2).

import { makeReason } from './explain';
import type {
  EnglishResult,
  InterviewTimeframe,
  LearnerProfile,
  LearnerSnapshot,
  PacingResult,
  PoolResolution,
  ProfileOverrides,
  Reason,
  ReasonCode,
  SettingsOverrides,
  SimulationMode,
} from './types';

export interface OnboardingContext {
  snapshot: LearnerSnapshot;
  pool: PoolResolution;
  english: EnglishResult;
  pacing: PacingResult;
}

export interface OnboardingRow {
  id: string;
  mode: SimulationMode;
  reasons: ReasonCode[];
  matches: (context: OnboardingContext) => boolean;
  example: {
    profile: ProfileOverrides;
    settings?: SettingsOverrides;
    english?: Partial<EnglishResult>;
  };
}

export interface OnboardingDecision {
  rowId: string;
  mode: SimulationMode;
  reasons: Reason[];
}

export function isProfileComplete(profile: LearnerProfile): boolean {
  return profile.learningMotivation !== null
    && profile.interviewTimeframe !== null
    && profile.selfRatedCivics !== null
    && profile.spokenEnglishLevel !== null;
}

function timeframeReason(timeframe: InterviewTimeframe | null): ReasonCode | null {
  switch (timeframe) {
    case 'within_1_month':
      return 'TIMEFRAME_URGENT';
    case 'one_to_three_months':
      return 'TIMEFRAME_STEADY';
    case 'over_3_months':
      return 'TIMEFRAME_RELAXED';
    case 'awaiting_notice':
      return 'TIMEFRAME_AWAITING_NOTICE';
    default:
      return null;
  }
}

export const ONBOARDING_TABLE: readonly OnboardingRow[] = [
  {
    id: 'special_65_20_high_self_rating',
    mode: 'standard',
    reasons: ['SPECIAL_CONSIDERATION_65_20', 'PROFILE_KNOWS_MOST'],
    matches: ({ snapshot, pool }) => pool.formatId === 'special_65_20'
      && !pool.specialListUnavailable
      && (snapshot.profile.selfRatedCivics === 'most' || snapshot.profile.selfRatedCivics === 'nearly_all'),
    example: {
      profile: {
        ageResidencyException: 'special_65_20',
        selfRatedCivics: 'most',
        learningMotivation: 'pass_interview',
        interviewTimeframe: 'one_to_three_months',
        spokenEnglishLevel: 'conversational',
        n400FilingWindow: 'before_2025_10_20',
      },
    },
  },
  {
    id: 'nearly_all',
    mode: 'standard',
    reasons: ['PROFILE_KNOWS_NEARLY_ALL'],
    matches: ({ snapshot }) => snapshot.profile.selfRatedCivics === 'nearly_all',
    example: {
      profile: {
        selfRatedCivics: 'nearly_all',
        learningMotivation: 'pass_interview',
        interviewTimeframe: 'one_to_three_months',
        spokenEnglishLevel: 'conversational',
        n400FilingWindow: 'on_or_after_2025_10_20',
      },
    },
  },
  {
    id: 'most_with_confidence_or_urgent',
    mode: 'standard',
    reasons: ['PROFILE_KNOWS_MOST', 'GOAL_CALM'],
    matches: ({ snapshot }) => snapshot.profile.selfRatedCivics === 'most'
      && (snapshot.profile.learningMotivation === 'build_confidence'
        || snapshot.profile.interviewTimeframe === 'within_1_month'),
    example: {
      profile: {
        selfRatedCivics: 'most',
        learningMotivation: 'build_confidence',
        interviewTimeframe: 'one_to_three_months',
        spokenEnglishLevel: 'conversational',
        n400FilingWindow: 'on_or_after_2025_10_20',
      },
    },
  },
  {
    id: 'most',
    mode: 'practice',
    reasons: ['PROFILE_KNOWS_MOST'],
    matches: ({ snapshot }) => snapshot.profile.selfRatedCivics === 'most',
    example: {
      profile: {
        selfRatedCivics: 'most',
        learningMotivation: 'pass_interview',
        interviewTimeframe: 'one_to_three_months',
        spokenEnglishLevel: 'conversational',
        n400FilingWindow: 'on_or_after_2025_10_20',
      },
    },
  },
  {
    id: 'some_learn_civics',
    mode: 'study',
    reasons: ['PROFILE_KNOWS_SOME', 'GOAL_LEARN'],
    matches: ({ snapshot }) => snapshot.profile.selfRatedCivics === 'some'
      && snapshot.profile.learningMotivation === 'learn_civics',
    example: {
      profile: {
        selfRatedCivics: 'some',
        learningMotivation: 'learn_civics',
        interviewTimeframe: 'over_3_months',
        spokenEnglishLevel: 'fluent',
        n400FilingWindow: 'not_filed',
      },
    },
  },
  {
    id: 'some',
    mode: 'practice',
    reasons: ['PROFILE_KNOWS_SOME'],
    matches: ({ snapshot }) => snapshot.profile.selfRatedCivics === 'some',
    example: {
      profile: {
        selfRatedCivics: 'some',
        learningMotivation: 'pass_interview',
        interviewTimeframe: 'one_to_three_months',
        spokenEnglishLevel: 'conversational',
        n400FilingWindow: 'on_or_after_2025_10_20',
      },
    },
  },
  {
    id: 'almost_none_urgent',
    mode: 'practice',
    reasons: ['PROFILE_NEW_TO_CIVICS', 'TIMEFRAME_URGENT'],
    matches: ({ snapshot }) => snapshot.profile.selfRatedCivics === 'almost_none'
      && snapshot.profile.interviewTimeframe === 'within_1_month',
    example: {
      profile: {
        selfRatedCivics: 'almost_none',
        learningMotivation: 'pass_interview',
        interviewTimeframe: 'within_1_month',
        spokenEnglishLevel: 'slow_simple',
        n400FilingWindow: 'on_or_after_2025_10_20',
      },
    },
  },
  {
    id: 'almost_none',
    mode: 'study',
    reasons: ['PROFILE_NEW_TO_CIVICS'],
    matches: ({ snapshot }) => snapshot.profile.selfRatedCivics === 'almost_none',
    example: {
      profile: {
        selfRatedCivics: 'almost_none',
        learningMotivation: 'pass_interview',
        interviewTimeframe: 'one_to_three_months',
        spokenEnglishLevel: 'conversational',
        n400FilingWindow: 'on_or_after_2025_10_20',
      },
    },
  },
  {
    id: 'profile_missing',
    mode: 'practice',
    reasons: ['PROFILE_INCOMPLETE'],
    matches: ({ snapshot }) => !isProfileComplete(snapshot.profile),
    example: {
      profile: {
        learningMotivation: null,
        interviewTimeframe: null,
        selfRatedCivics: null,
        spokenEnglishLevel: null,
        n400FilingWindow: null,
        ageResidencyException: null,
        onboardingStatus: 'skipped',
      },
    },
  },
];

function addReason(reasons: Reason[], code: ReasonCode, params: Reason['params'] = {}): void {
  if (!reasons.some((reason) => reason.code === code)) {
    reasons.push(makeReason(code, params));
  }
}

export function decideOnboardingMode(
  snapshot: LearnerSnapshot,
  context: Omit<OnboardingContext, 'snapshot'>,
): OnboardingDecision {
  const fullContext: OnboardingContext = { snapshot, ...context };
  const row = ONBOARDING_TABLE.find((entry) => entry.matches(fullContext))
    ?? ONBOARDING_TABLE[ONBOARDING_TABLE.length - 1];
  if (!row) throw new Error('Onboarding table is empty.');

  let mode = row.mode;
  const reasons = row.reasons.map((code) => makeReason(code));
  const timeframe = timeframeReason(snapshot.profile.interviewTimeframe);
  if (timeframe) addReason(reasons, timeframe, { timeframe: snapshot.profile.interviewTimeframe });
  if (mode === 'standard'
    && snapshot.profile.spokenEnglishLevel === 'just_starting'
    && context.english.required) {
    mode = 'practice';
    addReason(reasons, 'ENGLISH_SUPPORT');
  }

  return { rowId: row.id, mode, reasons };
}
