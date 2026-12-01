import type {
  AgeResidencyException,
  InterviewTimeframe,
  LearningMotivation,
  N400FilingWindow,
  PreferredLearningMode,
  SelfRatedCivics,
  SpokenEnglishLevel,
} from '../../types/settings';
import type { OnboardingIconId } from './icons';

// F-17 PR-G1: the single source of truth for onboarding option -> icon ids.
// Components render from this config; the uniqueness test reads the same config.

export type BadgeShape = 'rounded' | 'hex' | 'pill';

export interface OnboardingOption<TValue extends string = string> {
  value: TValue;
  labelKey: string;
  /** Every option shows exactly one glyph: an icon, or (age/residency) a numeric badge. */
  icon?: OnboardingIconId;
  /** Age/residency program name shown as LTR text in a shaped badge instead of an icon. */
  badge?: string;
  badgeShape?: BadgeShape;
  /** Locale key for the regulated inline insight shown after selection. */
  insightKey?: string;
  /** Learning Mode cards only. */
  descriptionKey?: string;
}

export type RequiredQuestionId = 'goal' | 'timing' | 'civics' | 'english';
export type OptionalQuestionId = 'filing' | 'exception';
export type RequiredAnswerValue =
  | LearningMotivation
  | InterviewTimeframe
  | SelfRatedCivics
  | SpokenEnglishLevel;
export type OptionalAnswerValue = N400FilingWindow | AgeResidencyException;

export interface OnboardingQuestionConfig<
  TId extends string,
  TValue extends string,
> {
  id: TId;
  textKey: string;
  shortKey: string;
  options: readonly OnboardingOption<TValue>[];
}

export interface LearningGoalAnswers {
  goal?: LearningMotivation;
  timing?: InterviewTimeframe;
  civics?: SelfRatedCivics;
  english?: SpokenEnglishLevel;
  filing?: N400FilingWindow;
  exception?: AgeResidencyException;
}

export const WELCOME_BENEFITS: readonly (OnboardingOption & { icon: OnboardingIconId })[] = [
  { value: 'pace', labelKey: 'onboarding.welcome.benefits.pace', icon: 'footsteps' },
  { value: 'feedback', labelKey: 'onboarding.welcome.benefits.feedback', icon: 'sparkles' },
  { value: 'progress', labelKey: 'onboarding.welcome.benefits.progress', icon: 'trend' },
];

export const REQUIRED_QUESTIONS: readonly OnboardingQuestionConfig<RequiredQuestionId, RequiredAnswerValue>[] = [
  {
    id: 'goal',
    textKey: 'onboarding.goal.questions.goal.text',
    shortKey: 'onboarding.goal.questions.goal.short',
    options: [
      { value: 'pass_interview', labelKey: 'onboarding.goal.questions.goal.options.pass_interview', icon: 'calcheck' },
      { value: 'learn_civics', labelKey: 'onboarding.goal.questions.goal.options.learn_civics', icon: 'capitol' },
      { value: 'practice_english', labelKey: 'onboarding.goal.questions.goal.options.practice_english', icon: 'mic' },
      { value: 'build_confidence', labelKey: 'onboarding.goal.questions.goal.options.build_confidence', icon: 'heart' },
    ],
  },
  {
    id: 'timing',
    textKey: 'onboarding.goal.questions.timing.text',
    shortKey: 'onboarding.goal.questions.timing.short',
    options: [
      { value: 'within_1_month', labelKey: 'onboarding.goal.questions.timing.options.within_1_month', icon: 'alarm' },
      { value: 'one_to_three_months', labelKey: 'onboarding.goal.questions.timing.options.one_to_three_months', icon: 'hourglass' },
      { value: 'over_3_months', labelKey: 'onboarding.goal.questions.timing.options.over_3_months', icon: 'summit' },
      { value: 'awaiting_notice', labelKey: 'onboarding.goal.questions.timing.options.awaiting_notice', icon: 'envelope' },
    ],
  },
  {
    id: 'civics',
    textKey: 'onboarding.goal.questions.civics.text',
    shortKey: 'onboarding.goal.questions.civics.short',
    options: [
      { value: 'almost_none', labelKey: 'onboarding.goal.questions.civics.options.almost_none', icon: 'seed' },
      { value: 'some', labelKey: 'onboarding.goal.questions.civics.options.some', icon: 'sprout' },
      { value: 'most', labelKey: 'onboarding.goal.questions.civics.options.most', icon: 'potplant' },
      { value: 'nearly_all', labelKey: 'onboarding.goal.questions.civics.options.nearly_all', icon: 'tree' },
    ],
  },
  {
    id: 'english',
    textKey: 'onboarding.goal.questions.english.text',
    shortKey: 'onboarding.goal.questions.english.short',
    options: [
      { value: 'just_starting', labelKey: 'onboarding.goal.questions.english.options.just_starting', icon: 'abc' },
      { value: 'slow_simple', labelKey: 'onboarding.goal.questions.english.options.slow_simple', icon: 'ear' },
      { value: 'conversational', labelKey: 'onboarding.goal.questions.english.options.conversational', icon: 'bubbles' },
      { value: 'fluent', labelKey: 'onboarding.goal.questions.english.options.fluent', icon: 'globe' },
    ],
  },
];

export const OPTIONAL_QUESTIONS: readonly OnboardingQuestionConfig<OptionalQuestionId, OptionalAnswerValue>[] = [
  {
    id: 'filing',
    textKey: 'onboarding.goal.filing.text',
    shortKey: 'onboarding.goal.filing.short',
    options: [
      {
        value: 'before_2025_10_20',
        labelKey: 'onboarding.goal.filing.options.before_2025_10_20',
        icon: 'folder',
        insightKey: 'onboarding.goal.filing.insight.before_2025_10_20',
      },
      {
        value: 'on_or_after_2025_10_20',
        labelKey: 'onboarding.goal.filing.options.on_or_after_2025_10_20',
        icon: 'newdoc',
        insightKey: 'onboarding.goal.filing.insight.on_or_after_2025_10_20',
      },
      {
        value: 'not_filed',
        labelKey: 'onboarding.goal.filing.options.not_filed',
        icon: 'pencil',
        insightKey: 'onboarding.goal.filing.insight.not_filed',
      },
      {
        value: 'unsure',
        labelKey: 'onboarding.goal.filing.options.unsure',
        icon: 'help',
        insightKey: 'onboarding.goal.filing.insight.unsure',
      },
    ],
  },
  {
    id: 'exception',
    textKey: 'onboarding.goal.exception.text',
    shortKey: 'onboarding.goal.exception.short',
    options: [
      {
        value: 'exception_50_20',
        labelKey: 'onboarding.goal.exception.options.exception_50_20',
        badge: '50/20',
        badgeShape: 'rounded',
        insightKey: 'onboarding.goal.exception.insight.exception_50_20',
      },
      {
        value: 'exception_55_15',
        labelKey: 'onboarding.goal.exception.options.exception_55_15',
        badge: '55/15',
        badgeShape: 'hex',
        insightKey: 'onboarding.goal.exception.insight.exception_55_15',
      },
      {
        value: 'special_65_20',
        labelKey: 'onboarding.goal.exception.options.special_65_20',
        badge: '65/20',
        badgeShape: 'pill',
        insightKey: 'onboarding.goal.exception.insight.special_65_20',
      },
      {
        value: 'none',
        labelKey: 'onboarding.goal.exception.options.none',
        icon: 'none',
        insightKey: 'onboarding.goal.exception.insight.none',
      },
    ],
  },
];

export const MODE_OPTIONS: readonly OnboardingOption<PreferredLearningMode>[] = [
  {
    value: 'standard',
    labelKey: 'onboarding.mode.options.standard.label',
    descriptionKey: 'onboarding.mode.options.standard.description',
    icon: 'users',
  },
  {
    value: 'practice',
    labelKey: 'onboarding.mode.options.practice.label',
    descriptionKey: 'onboarding.mode.options.practice.description',
    icon: 'gradcap',
  },
  {
    value: 'study',
    labelKey: 'onboarding.mode.options.study.label',
    descriptionKey: 'onboarding.mode.options.study.description',
    icon: 'book',
  },
];

/** Every option/icon pair in the flow. Used by the uniqueness regression. */
export const ONBOARDING_OPTIONS: readonly OnboardingOption[] = [
  ...WELCOME_BENEFITS,
  ...REQUIRED_QUESTIONS.flatMap((question) => question.options),
  ...OPTIONAL_QUESTIONS.flatMap((question) => question.options),
  ...MODE_OPTIONS,
];

export const REQUIRED_ANSWER_COUNT = REQUIRED_QUESTIONS.length;

export function countRequiredAnswers(answers: LearningGoalAnswers): number {
  return REQUIRED_QUESTIONS.filter((question) => answers[question.id] !== undefined).length;
}
