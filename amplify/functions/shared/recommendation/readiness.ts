// F-17 PLAN-REC-01 PR-07: exact pass probability, band, sufficiency and gains.

import {
  GAIN_TARGET,
  GAIN_UNSEEN_CANDIDATES,
  P_MAX,
  P_MIN,
  READY_BUILDING_P,
  READY_ENTRY,
  READY_MIN_ITEMS,
  READY_MIN_SHARE,
  READY_ON_TRACK_P,
  RECALL_FLOOR,
  SPECIAL_READY_MIN_ITEMS,
  Z,
} from './params';
import { diffDays } from './time';
import type {
  BankItem,
  ExamFormat,
  ItemModelResult,
  ItemState,
  LearnerSnapshot,
  ReadinessLabel,
  ReadinessResult,
} from './types';

export interface ReadinessInput {
  snapshot: LearnerSnapshot;
  poolItems: readonly BankItem[];
  model: ItemModelResult;
  format: ExamFormat;
}

export interface PassDistribution {
  distribution: number[];
  total: number;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

export function binomial(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let result = 1;
  for (let index = 1; index <= k; index += 1) {
    result = (result * (n - k + index)) / index;
  }
  return result;
}

/**
 * Exact n-subset pass distribution for independent item probabilities.
 * When passMark is supplied, counts at or above it are saturated into the
 * final bucket, which halves the inner loop for the real exam formats while
 * preserving both the pass probability and the mass identity.
 */
export function passDistribution(
  probabilities: readonly number[],
  questionCount: number,
  passMark: number = questionCount,
): PassDistribution {
  const questions = Math.max(0, Math.min(questionCount, probabilities.length));
  const cap = Math.max(0, Math.min(passMark, questions));
  const stride = cap + 1;
  const rows = questions + 1;
  const table = new Float64Array(rows * stride);
  table[0] = 1;

  for (let itemIndex = 0; itemIndex < probabilities.length; itemIndex += 1) {
    const p = clamp(probabilities[itemIndex] ?? 0, 0, 1);
    const oneMinusP = 1 - p;
    const maxChosen = Math.min(itemIndex, questions - 1);
    for (let chosen = maxChosen; chosen >= 0; chosen -= 1) {
      const row = chosen * stride;
      const nextRow = (chosen + 1) * stride;
      const maxCorrect = Math.min(chosen, cap);
      for (let correct = 0; correct <= maxCorrect; correct += 1) {
        const value = table[row + correct];
        if (value === 0) continue;
        const nextCorrect = correct < cap ? correct + 1 : cap;
        table[nextRow + nextCorrect] += value * p;
        table[nextRow + correct] += value * oneMinusP;
      }
    }
  }

  const start = questions * stride;
  const distribution = Array.from(table.slice(start, start + stride));
  return {
    distribution,
    total: distribution.reduce((sum, value) => sum + value, 0),
  };
}

/** Builds the exact DP table F[j][c] for j=0..questions, c=0..cap. */
function buildDPTable(
  probabilities: readonly number[],
  questions: number,
  cap: number,
): Float64Array {
  const stride = cap + 1;
  const rows = questions + 1;
  const table = new Float64Array(rows * stride);
  table[0] = 1;

  for (let itemIndex = 0; itemIndex < probabilities.length; itemIndex += 1) {
    const p = clamp(probabilities[itemIndex] ?? 0, 0, 1);
    const oneMinusP = 1 - p;
    const maxChosen = Math.min(itemIndex, questions - 1);
    for (let chosen = maxChosen; chosen >= 0; chosen -= 1) {
      const row = chosen * stride;
      const nextRow = (chosen + 1) * stride;
      const maxCorrect = Math.min(chosen, cap);
      for (let correct = 0; correct <= maxCorrect; correct += 1) {
        const value = table[row + correct];
        if (value === 0) continue;
        const nextCorrect = correct < cap ? correct + 1 : cap;
        table[nextRow + nextCorrect] += value * p;
        table[nextRow + correct] += value * oneMinusP;
      }
    }
  }
  return table;
}

/** Pass probability from a DP table built by buildDPTable. */
function passFromTable(
  table: Float64Array,
  questions: number,
  cap: number,
  passMark: number,
): number {
  const stride = cap + 1;
  const start = questions * stride;
  const passIndex = Math.min(passMark, cap);
  let total = 0;
  let passing = 0;
  for (let c = 0; c <= cap; c += 1) {
    const value = table[start + c];
    total += value;
    if (c >= passIndex) passing += value;
  }
  if (total <= 0) return 0;
  return clamp(passing / total, 0, 1);
}

/**
 * Removes one item with probability `p` from a DP table, returning the table
 * for the remaining items. Uses the leave-one-out recurrence:
 *   G[j][c] = F[j][c] - G[j-1][c-1]*p - G[j-1][c]*(1-p)
 * Computed in ascending j and c so dependencies are already resolved.
 */
function removeItem(
  table: Float64Array,
  questions: number,
  cap: number,
  p: number,
): Float64Array {
  const stride = cap + 1;
  const rows = questions + 1;
  const oneMinusP = 1 - p;
  const result = new Float64Array(rows * stride);

  for (let chosen = 0; chosen <= questions; chosen += 1) {
    const row = chosen * stride;
    const prevRow = (chosen - 1) * stride;
    const maxCorrect = Math.min(chosen, cap);
    for (let correct = 0; correct <= maxCorrect; correct += 1) {
      let value = table[row + correct];
      if (chosen >= 1) {
        if (correct >= 1) value -= result[prevRow + correct - 1] * p;
        if (correct < cap) {
          value -= result[prevRow + correct] * oneMinusP;
        } else {
          // Both branches land on cap when already at cap.
          value -= result[prevRow + correct];
        }
      }
      result[row + correct] = value;
    }
  }
  return result;
}

/** Adds one item with probability `p` to a DP table. */
function addItem(
  table: Float64Array,
  questions: number,
  cap: number,
  p: number,
): Float64Array {
  const stride = cap + 1;
  const rows = questions + 1;
  const oneMinusP = 1 - p;
  const result = new Float64Array(rows * stride);

  for (let chosen = 0; chosen <= questions; chosen += 1) {
    const row = chosen * stride;
    const maxCorrect = Math.min(chosen, cap);
    for (let correct = 0; correct <= maxCorrect; correct += 1) {
      const value = table[row + correct];
      if (value === 0) continue;
      // Not included: the subset stays at the same size.
      result[row + correct] += value;
      if (chosen < questions) {
        const nextRow = (chosen + 1) * stride;
        const nextCorrect = correct < cap ? correct + 1 : cap;
        // Included and correct.
        result[nextRow + nextCorrect] += value * p;
        // Included and incorrect.
        result[nextRow + correct] += value * oneMinusP;
      }
    }
  }
  return result;
}

export function passProbability(
  probabilities: readonly number[],
  questionCount: number,
  passMark: number,
): number {
  const questions = Math.max(0, Math.min(questionCount, probabilities.length));
  const cap = Math.max(0, Math.min(passMark, questions));
  const table = buildDPTable(probabilities, questions, cap);
  return passFromTable(table, questions, cap, passMark);
}

export function labelForProbability(probability: number): ReadinessLabel {
  if (probability >= READY_ENTRY) return 'ready';
  if (probability >= READY_ON_TRACK_P) return 'on_track';
  if (probability >= READY_BUILDING_P) return 'building';
  return 'starting';
}

function recallMultiplier(state: ItemState, now: string): number {
  if (state.lastSuccessAt === null) return 1;
  const elapsed = Math.max(0, diffDays(state.lastSuccessAt, now));
  const recall = 2 ** (-elapsed / state.halfLifeDays);
  return RECALL_FLOOR + (1 - RECALL_FLOOR) * recall;
}

function probabilitiesFor(input: ReadinessInput): number[] {
  return input.poolItems.map((item) => input.model.items[item.id]?.pKnow ?? 0);
}

function requiredDistinctItems(format: ExamFormat): number {
  const poolSize = format.poolSize;
  if (format.id === 'special_65_20') return SPECIAL_READY_MIN_ITEMS;
  return Math.max(READY_MIN_ITEMS, Math.ceil(READY_MIN_SHARE * poolSize));
}

function hasEnoughMockAnswers(input: ReadinessInput): boolean {
  return input.snapshot.mockExams.some((exam) => {
    if (exam.status !== 'completed') return false;
    const answered = exam.questionIds.length
      || (exam.correctCount ?? 0) + (exam.incorrectCount ?? 0);
    return answered >= input.format.questionCount;
  });
}

export function computeReadiness(input: ReadinessInput): ReadinessResult {
  const required = requiredDistinctItems(input.format);
  const sufficient = input.model.distinctItemsSeen >= required || hasEnoughMockAnswers(input);
  if (!sufficient) {
    return {
      sufficient: false,
      probability: null,
      low: null,
      high: null,
      label: 'starting',
      minimumAnswersToEstimate: Math.max(0, required - input.model.distinctItemsSeen),
    };
  }

  const probabilities = probabilitiesFor(input);
  const probability = passProbability(probabilities, input.format.questionCount, input.format.passMark);
  const lowProbabilities = input.poolItems.map((item, index) => {
    const state = input.model.items[item.id];
    if (!state) return probabilities[index] ?? 0;
    return clamp((probabilities[index] ?? 0) - Z * state.sigma * recallMultiplier(state, input.snapshot.now), P_MIN, P_MAX);
  });
  const highProbabilities = input.poolItems.map((item, index) => {
    const state = input.model.items[item.id];
    if (!state) return probabilities[index] ?? 0;
    return clamp((probabilities[index] ?? 0) + Z * state.sigma * recallMultiplier(state, input.snapshot.now), P_MIN, P_MAX);
  });

  const low = passProbability(lowProbabilities, input.format.questionCount, input.format.passMark);
  const high = passProbability(highProbabilities, input.format.questionCount, input.format.passMark);
  return {
    sufficient: true,
    probability: clamp(probability, 0, 1),
    low: clamp(Math.min(low, probability), 0, 1),
    high: clamp(Math.max(high, probability), 0, 1),
    label: labelForProbability(probability),
    minimumAnswersToEstimate: null,
  };
}

export interface MarginalGainResult {
  baseline: number;
  gains: Record<string, number>;
}

export function computeMarginalGains(
  input: ReadinessInput,
  baselineProbability?: number,
): MarginalGainResult {
  const probabilities = probabilitiesFor(input);
  const questions = input.format.questionCount;
  const cap = Math.max(0, Math.min(input.format.passMark, questions));
  const baseline = baselineProbability
    ?? passFromTable(buildDPTable(probabilities, questions, cap), questions, cap, input.format.passMark);
  const seen = input.poolItems.filter((item) => {
    const state = input.model.items[item.id];
    return state !== undefined && state.attempts > 0 && state.status !== 'mastered';
  });
  const unseen = input.poolItems
    .filter((item) => input.model.items[item.id]?.attempts === 0)
    .slice(0, GAIN_UNSEEN_CANDIDATES);
  const candidates = [...seen, ...unseen];
  const gains: Record<string, number> = {};
  const indexById = new Map<string, number>();
  for (let index = 0; index < input.poolItems.length; index += 1) {
    indexById.set(input.poolItems[index].id, index);
  }

  // Build the base DP table once; each candidate removes one item from it.
  const baseTable = buildDPTable(probabilities, questions, cap);

  for (const item of candidates) {
    const index = indexById.get(item.id);
    if (index === undefined) continue;
    const previous = probabilities[index] ?? 0;
    const boosted = Math.max(previous, GAIN_TARGET);
    if (boosted === previous) {
      gains[item.id] = 0;
      continue;
    }
    // Leave-one-out: remove the item from the base table, then add it boosted.
    const without = removeItem(baseTable, questions, cap, previous);
    const boostedTable = addItem(without, questions, cap, boosted);
    const raised = passFromTable(boostedTable, questions, cap, input.format.passMark);
    gains[item.id] = Math.max(0, raised - baseline);
  }

  return { baseline, gains };
}
