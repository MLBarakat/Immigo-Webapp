// F-17 PLAN-REC-01 PR-06: per-item knowledge model from Appendix A formulas.

import {
  CALIBRATION_GAP,
  CALIBRATION_MIN_ITEMS,
  H_FIRST,
  H_MAX,
  H_MIN,
  LAPSE_FACTOR,
  LAPSE_THRESHOLD,
  MASSED_GAIN,
  MASTERED_DISTINCT_DATES,
  MASTERED_P,
  MASTERED_UNASSISTED,
  P_MAX,
  P_MIN,
  PRIOR_BLEND_ITEMS,
  PRIOR_MEAN,
  PRIOR_STRENGTH,
  RECALL_FLOOR,
  RECENCY_DECAY,
  RETENTION_TARGET,
  SHAKY_P,
  SOLID_P,
  SPACED_GAIN,
  SPACED_RATIO,
} from './params';
import { addDays, diffDays, localDate } from './time';
import type {
  BankItem,
  Calibration,
  Evidence,
  HalfLifeResult,
  ItemModelResult,
  ItemState,
  ItemStatus,
  LearnerSnapshot,
  Posterior,
  PriorBlend,
  SelfRatedCivics,
} from './types';

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function computePriorBlend(
  selfRated: SelfRatedCivics | null,
  evidence: readonly Evidence[],
): PriorBlend {
  const firstOutcomeByItem = new Map<string, number>();
  for (const entry of evidence) {
    if (!firstOutcomeByItem.has(entry.itemId)) {
      firstOutcomeByItem.set(entry.itemId, entry.y);
    }
  }
  const distinctItemsSeen = firstOutcomeByItem.size;
  const selfMean = selfRated === null ? PRIOR_MEAN.missing : PRIOR_MEAN[selfRated];
  const observedMean = distinctItemsSeen > 0
    ? [...firstOutcomeByItem.values()].reduce((sum, value) => sum + value, 0) / distinctItemsSeen
    : null;
  const blendWeight = Math.min(1, distinctItemsSeen / PRIOR_BLEND_ITEMS);
  const mean = observedMean === null
    ? selfMean
    : (1 - blendWeight) * selfMean + blendWeight * observedMean;

  return {
    selfMean,
    observedMean,
    blendWeight,
    mean,
    alpha0: mean * PRIOR_STRENGTH,
    beta0: (1 - mean) * PRIOR_STRENGTH,
    distinctItemsSeen,
  };
}

export function computePosterior(
  alpha0: number,
  beta0: number,
  evidence: readonly Evidence[],
): Posterior {
  let correct = 0;
  let incorrect = 0;
  let recency = RECENCY_DECAY ** Math.max(0, evidence.length - 1);
  const decayInverse = 1 / RECENCY_DECAY;
  for (let index = 0; index < evidence.length; index += 1) {
    const entry = evidence[index];
    if (!entry) continue;
    correct += entry.w * recency * entry.y;
    incorrect += entry.w * recency * (1 - entry.y);
    recency *= decayInverse;
  }
  const alpha = alpha0 + correct;
  const beta = beta0 + incorrect;
  const mu = alpha / (alpha + beta);
  return {
    alpha,
    beta,
    mu,
    sigma: Math.sqrt((mu * (1 - mu)) / (alpha + beta + 1)),
  };
}

export function recallProbability(lastSuccessAt: string, halfLifeDays: number, now: string): number {
  return 2 ** (-diffDays(lastSuccessAt, now) / halfLifeDays);
}

export function classifyItemStatus(input: {
  evidenceCount: number;
  pKnow: number;
  unassistedSuccesses: number;
  distinctSuccessDates: number;
  wasMastered: boolean;
}): ItemStatus {
  if (input.evidenceCount === 0) return 'unseen';
  if (input.wasMastered && input.pKnow < LAPSE_THRESHOLD) return 'lapsed';
  if (input.pKnow >= MASTERED_P
    && input.unassistedSuccesses >= MASTERED_UNASSISTED
    && input.distinctSuccessDates >= MASTERED_DISTINCT_DATES) return 'mastered';
  if (input.pKnow >= SOLID_P) return 'solid';
  if (input.pKnow >= SHAKY_P) return 'shaky';
  return 'learning';
}

export function computeHalfLife(
  evidence: readonly Evidence[],
  prior: Pick<PriorBlend, 'alpha0' | 'beta0'> = { alpha0: 1, beta0: 1 },
): HalfLifeResult {
  let halfLifeDays = H_MIN;
  let lastSuccessAt: string | null = null;
  let wasMastered = false;
  let unassistedSuccesses = 0;
  const successDates = new Set<string>();
  let weightedCorrect = 0;
  let weightedIncorrect = 0;

  for (let index = 0; index < evidence.length; index += 1) {
    const entry = evidence[index];
    if (!entry) continue;
    weightedCorrect *= RECENCY_DECAY;
    weightedIncorrect *= RECENCY_DECAY;
    weightedCorrect += entry.w * entry.y;
    weightedIncorrect += entry.w * (1 - entry.y);

    if (entry.y === 1) {
      if (lastSuccessAt === null) {
        halfLifeDays = H_FIRST;
      } else {
        const gap = diffDays(lastSuccessAt, entry.t);
        const spaced = gap >= SPACED_RATIO * halfLifeDays;
        halfLifeDays = Math.min(
          H_MAX,
          halfLifeDays * (1 + (spaced ? SPACED_GAIN : MASSED_GAIN) * entry.w),
        );
      }
      lastSuccessAt = entry.t;
      if (entry.unassisted || entry.legacy) unassistedSuccesses += 1;
      successDates.add(entry.localDate || localDate(entry.t, 'UTC'));
    } else if (entry.y === 0) {
      halfLifeDays = Math.max(H_MIN, halfLifeDays * LAPSE_FACTOR);
    }

    const alpha = prior.alpha0 + weightedCorrect;
    const beta = prior.beta0 + weightedIncorrect;
    const mu = alpha / (alpha + beta);
    const recall = lastSuccessAt === null ? 1 : recallProbability(lastSuccessAt, halfLifeDays, entry.t);
    const pKnow = clamp(
      mu * (RECALL_FLOOR + (1 - RECALL_FLOOR) * recall),
      P_MIN,
      P_MAX,
    );
    if (pKnow >= MASTERED_P
      && unassistedSuccesses >= MASTERED_UNASSISTED
      && successDates.size >= MASTERED_DISTINCT_DATES) {
      wasMastered = true;
    }
  }

  return {
    halfLifeDays,
    lastSuccessAt,
    wasMastered,
    unassistedSuccesses,
    distinctSuccessDates: successDates.size,
  };
}

function computeCalibration(prior: PriorBlend): Calibration {
  if (prior.distinctItemsSeen < CALIBRATION_MIN_ITEMS || prior.observedMean === null) {
    return { gap: null, label: 'unknown' };
  }
  const gap = prior.selfMean - prior.observedMean;
  const label = gap > CALIBRATION_GAP
    ? 'self_higher'
    : gap < -CALIBRATION_GAP ? 'self_lower' : 'aligned';
  return { gap, label };
}

export function computeItemModel(
  snapshot: LearnerSnapshot,
  evidence: readonly Evidence[],
  poolItems: readonly BankItem[],
): ItemModelResult {
  const prior = computePriorBlend(snapshot.profile.selfRatedCivics, evidence);
  const byItem = new Map<string, Evidence[]>();
  for (const entry of evidence) {
    const list = byItem.get(entry.itemId);
    if (list) list.push(entry);
    else byItem.set(entry.itemId, [entry]);
  }

  const items: Record<string, ItemState> = {};
  const retentionInterval = Math.log2(1 / RETENTION_TARGET);

  for (const item of poolItems) {
    const itemEvidence = byItem.get(item.id) ?? [];
    if (itemEvidence.length === 0) {
      const mean = prior.mean;
      items[item.id] = {
        itemId: item.id,
        status: 'unseen',
        pKnow: round2(mean),
        sigma: Math.sqrt((mean * (1 - mean)) / (2 * PRIOR_STRENGTH + 1)),
        dueAt: null,
        overdueRatio: 0,
        halfLifeDays: H_MIN,
        lastSuccessAt: null,
        attempts: 0,
        wasMastered: false,
        unassistedSuccesses: 0,
        distinctSuccessDates: 0,
      };
      continue;
    }

    const posterior = computePosterior(prior.alpha0, prior.beta0, itemEvidence);
    const halfLife = computeHalfLife(itemEvidence, prior);
    const recall = halfLife.lastSuccessAt === null
      ? 1
      : recallProbability(halfLife.lastSuccessAt, halfLife.halfLifeDays, snapshot.now);
    const pKnow = clamp(
      posterior.mu * (RECALL_FLOOR + (1 - RECALL_FLOOR) * recall),
      P_MIN,
      P_MAX,
    );
    const dueAt = halfLife.lastSuccessAt === null
      ? null
      : addDays(halfLife.lastSuccessAt, halfLife.halfLifeDays * retentionInterval);
    const overdueRatio = dueAt === null
      ? 0
      : Math.max(0, diffDays(dueAt, snapshot.now) / (halfLife.halfLifeDays * retentionInterval));

    items[item.id] = {
      itemId: item.id,
      status: classifyItemStatus({
        evidenceCount: itemEvidence.length,
        pKnow,
        unassistedSuccesses: halfLife.unassistedSuccesses,
        distinctSuccessDates: halfLife.distinctSuccessDates,
        wasMastered: halfLife.wasMastered,
      }),
      pKnow: round2(pKnow),
      sigma: posterior.sigma,
      dueAt,
      overdueRatio,
      halfLifeDays: halfLife.halfLifeDays,
      lastSuccessAt: halfLife.lastSuccessAt,
      attempts: itemEvidence.length,
      wasMastered: halfLife.wasMastered,
      unassistedSuccesses: halfLife.unassistedSuccesses,
      distinctSuccessDates: halfLife.distinctSuccessDates,
    };
  }

  return {
    items,
    calibration: computeCalibration(prior),
    distinctItemsSeen: prior.distinctItemsSeen,
    prior,
  };
}
