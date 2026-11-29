// F-17 PLAN-REC-01 PR-F: privacy-safe shadow instrumentation. The diff record
// contains codes plus a hashed user id only; no profile values, plan JSON, item
// text or transcript ever reaches the log.

import { createHash } from 'node:crypto';
import { ENGINE_VERSION } from '../params';
import type { RecommendationPlan } from '../types';
import type { RecommendationDb } from './supabase';

export type EngineMode = 'off' | 'shadow' | 'on';

export type ShadowSurface =
  | 'mode_gate'
  | 'exam_review'
  | 'item_selection'
  | 'daily_report';

export function getEngineMode(): EngineMode {
  const configured = process.env.RECOMMENDATION_ENGINE_MODE;
  return configured === 'on' || configured === 'shadow' ? configured : 'off';
}

export function hashUserId(userId: string): string {
  return createHash('sha256').update(userId).digest('hex');
}

function engineChoiceFromPlan(plan: RecommendationPlan): string {
  const mode = plan.primary.params.mode;
  return mode ? `${plan.primary.type}:${mode}` : plan.primary.type;
}

export async function logShadowDiff(input: {
  db: RecommendationDb;
  userId: string;
  surface: ShadowSurface;
  legacyChoice: string;
  now?: string;
}): Promise<void> {
  if (getEngineMode() !== 'shadow') return;
  try {
    // Load only when the diff is actually needed. The legacy Lambdas import
    // this hook at module load; keeping the engine out of that path avoids
    // adding engine transform cost to unrelated 401 and validation requests.
    const [{ computePlan }, { buildLearnerSnapshot }] = await Promise.all([
      import('../index'),
      import('./snapshotBuilder'),
    ]);
    const now = input.now ?? new Date().toISOString();
    const snapshot = await buildLearnerSnapshot(input.db, input.userId, now);
    const plan = computePlan(snapshot);
    const engineChoice = engineChoiceFromPlan(plan);
    console.log(`[Recommendation-ShadowDiff] ${JSON.stringify({
      engineVersion: plan.engineVersion || ENGINE_VERSION,
      surface: input.surface,
      legacyChoice: input.legacyChoice,
      engineChoice,
      agree: input.legacyChoice === engineChoice,
      userHash: hashUserId(input.userId),
    })}`);
  } catch {
    console.warn('[Recommendation-ShadowDiff] {"code":"ENGINE_DIFF_UNAVAILABLE"}');
  }
}

export function logLegacyGoalPath(userId: string): void {
  if (getEngineMode() === 'off') return;
  console.log(`[Recommendation-LegacyGoalPath] ${JSON.stringify({
    event: 'legacy_goal_path',
    userHash: hashUserId(userId),
  })}`);
}
