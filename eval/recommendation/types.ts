// F-17 PLAN-REC-01 PR-08b: plain contract for the simulation eval.
// These types describe only synthetic runs and metrics; they are not used by
// the recommendation engine or any production caller.

export interface RecommendationEvalOptions {
  learners: number;
  days: number;
  seed: string;
}

export interface EngineEvalCalls {
  computePlan: number;
  selectNextItem: number;
}

export interface LegacyEvalCalls {
  legacyModeRule: number;
  legacySelection: number;
}

export interface PolicyEvalMetrics {
  medianDaysToPass: number;
  daysToPass: number[];
  unexplainedFlipsPer7Days: number;
  cooldownReShows: number;
  readinessBrier: number | null;
  stuckStageShare: number;
}

export interface EngineEvalMetrics extends PolicyEvalMetrics {
  readinessBrier: number;
  calls: EngineEvalCalls;
}

export interface LegacyEvalMetrics extends PolicyEvalMetrics {
  readinessBrier: null;
  calls: LegacyEvalCalls;
}

export interface RecommendationEvalResult {
  options: RecommendationEvalOptions;
  engine: EngineEvalMetrics;
  baseline: LegacyEvalMetrics;
  sc6: {
    passed: boolean;
    medianDeltaDays: number;
    reasons: string[];
  };
}
