// F-17 PLAN-REC-01 Appendix A: every engine constant lives here.
// Parameter-only changes bump ENGINE_VERSION's minor part; formula/policy
// changes bump the major part.

export const ENGINE_VERSION = 'reco-2.0.0';
export const SPECIAL_LIST_SIZE = 20;

export const EVIDENCE_WEIGHT = {
  standard: { unassisted: 1.0, assisted: 0.7, legacy: 1.0 },
  practice: { unassisted: 0.8, assisted: 0.4, legacy: 0.6 },
  study: { unassisted: 0.3, assisted: 0.2, legacy: 0.3 },
} as const;

export const CRAM_WINDOW_MIN = 15;
export const CRAM_FACTOR = 0.5;

export const PRIOR_MEAN = {
  almost_none: 0.1,
  some: 0.35,
  most: 0.6,
  nearly_all: 0.8,
  missing: 0.3,
} as const;
export const PRIOR_STRENGTH = 2;
export const PRIOR_BLEND_ITEMS = 30;
export const RECENCY_DECAY = 0.85;

export const H_FIRST = 2;
export const H_MIN = 0.5;
export const H_MAX = 180;
export const SPACED_RATIO = 0.5;
export const SPACED_GAIN = 1.2;
export const MASSED_GAIN = 0.2;
export const LAPSE_FACTOR = 0.35;

export const RECALL_FLOOR = 0.4;
export const P_MIN = 0.02;
export const P_MAX = 0.98;
export const RETENTION_TARGET = 0.85;

export const MASTERED_P = 0.85;
export const MASTERED_UNASSISTED = 2;
export const MASTERED_DISTINCT_DATES = 2;
export const SOLID_P = 0.7;
export const SHAKY_P = 0.4;
export const LAPSE_THRESHOLD = 0.6;
export const CALIBRATION_MIN_ITEMS = 20;
export const CALIBRATION_GAP = 0.25;

export const Z = 1.0;
export const READY_MIN_ITEMS = 15;
export const READY_MIN_SHARE = 0.25;
export const SPECIAL_READY_MIN_ITEMS = 10;
export const GAIN_TARGET = 0.9;
export const GAIN_UNSEEN_CANDIDATES = 40;
export const READY_ON_TRACK_P = 0.7;
export const READY_BUILDING_P = 0.4;

export const ENGLISH_WINDOW = 6;
export const ENGLISH_READY_RECENT = 2;
export const ENGLISH_READY_RATE = 0.75;
export const ENGLISH_ON_TRACK_RATE = 0.5;
export const VOICE_FRICTION_WINDOW = 50;
export const VOICE_FRICTION_MIN = 30;
export const VOICE_FRICTION_RATE = 0.1;

export const TIMEFRAME_DAYS = {
  within_1_month: 21,
  one_to_three_months: 60,
  over_3_months: 120,
  awaiting_notice: 90,
} as const;
export const NEW_ITEM_ANSWERS = 3.0;
export const WEAK_ITEM_ANSWERS = 2.0;
export const STUDY_DAYS_PER_WEEK = 5;
export const DAILY_MIN = 5;
export const DAILY_MAX = 40;
export const DEFAULT_WEEKLY_TARGET = 20;
export const BUFFER_DAYS = 7;

export const COVERAGE_FOUNDATION = 0.4;
export const REHEARSING_READY = 0.6;
export const REHEARSING_CONFIDENCE = 0.5;
export const REHEARSING_STAY = 0.5;
export const READY_ENTRY = 0.9;
export const READY_STAY = 0.82;
export const MOCK_RECENCY_DAYS = 14;
export const BREAK_DAYS = 7;
export const FINAL_WEEK_DAYS = 7;
export const CATEGORY_NEW_COVERAGE = 0.2;
export const CATEGORY_WEAK_KNOW = 0.55;
export const CATEGORY_STRONG_KNOW = 0.8;
export const FOCUS_MAX_CATEGORIES = 3;
export const MOCK_RECENT_HOURS = 24;
export const MAX_REASONS = 3;
export const MAX_SECONDARY = 2;

export const P10_STALENESS_DAYS = 14;
export const P60_ACTIVE_DAYS = 3;
export const P60_ANSWERS = 40;
export const P60_CONFIDENCE_ACTIVE_DAYS = 2;
export const P60_CONFIDENCE_ANSWERS = 30;
export const P70_DAYS = 7;
export const BEHIND_MULTIPLIER = 1.15;
export const FINAL_WEEK_MULTIPLIER = 1.25;
export const RELAXED_MULTIPLIER = 0.95;

export const COOLDOWN_HOURS = 72;
export const CHOICE_RESPECT_DAYS = 3;
export const USER_FOCUS_RECENCY_DAYS = 7;
export const REVIEW_SLOT_EVERY = 4;
export const MAX_EVIDENCE_ROWS = 5000;
export const ITEM_QUEUE_MAX = 40;

/**
 * Plan v4 §5.9: adaptive set sizing constants. Every value is a
 * [ASSUMPTION → validate via pilot]; changing one bumps the engine's minor
 * version. Formula changes bump the major part.
 */
export const SET_PARAMS = {
  FLOOR: 5,
  STUDY_CAP: 10,
  STUDY_NEW_MAX: 7,
  PRACTICE_CAP: 15,
  FINAL_WEEK_PRACTICE_CAP: 20,
  SPECIAL_CAP: 10,
  SIT_SHORT: 8,
  SIT_STD: 10,
  SIT_LONG: 12,
  STUDY_TIME_MULT: 1.4,
  SEC_DEFAULT: {
    just_starting: 75,
    slow_simple: 60,
    conversational: 45,
    fluent: 35,
    null: 60,
  },
  MEDIAN_MIN_SAMPLES: 15,
  TARGET: 0.85,
  DIFF_GAIN: 0.8,
  DIFF_MIN: 0.75,
  DIFF_MAX: 1.1,
  EXIT_SHRINK: 0.8,
  STREAK_GROW: 1.05,
  CAL_SHRINK: 0.9,
  F_MIN: 0.7,
  F_MAX: 1.15,
  CATCHUP: 1.5,
  DAILY_MIN: 5,
  RETURN_DAYS: 4,
  RETURN_CAP: 6,
  NEW_CAP: 6,
  NEW_ACTIVITIES: 3,
  NEW_SEEN: 20,
  IRREGULAR_DAYS: 4,
  BONUS_SIZE: 6,
  SOFT_MULT: 2.5,
  SOFT_MINUTES: 60,
  BONUS_DISMISS_LIMIT: 2,
  CORE_DAY_MINUTES: 40,
  TAIL_MIN: 3,
  STRUGGLE_FD: 0.9,
  FATIGUE_MIN_ANSWERS: 4,
  FATIGUE_ACC_DROP: 0.3,
  FATIGUE_SLOW: 1.5,
  FATIGUE_MISSES: 3,
  DEFAULT_AHAT: 0.85,
  COMEBACK_MIN_GAP_H: 2,
  COMEBACK_MIN_ITEMS: 5,
  COMEBACK_LATEST_HOUR: 21,
} as const;

export type SetParams = typeof SET_PARAMS;
