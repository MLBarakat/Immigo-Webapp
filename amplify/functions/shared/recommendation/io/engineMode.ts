// F-17: the one switch for the recommendation engine. The engine is on by default; setting
// RECOMMENDATION_ENGINE_MODE=off is a kill switch that returns an empty plan and hides the
// recommendation surfaces. It never re-enables any legacy recommender (those are retired).

export type EngineMode = 'off' | 'on';

export function getEngineMode(): EngineMode {
  return process.env.RECOMMENDATION_ENGINE_MODE === 'off' ? 'off' : 'on';
}
