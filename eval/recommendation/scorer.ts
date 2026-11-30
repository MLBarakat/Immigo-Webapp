// F-17 PLAN-REC-01 PR-08b: pure scoring helpers for the simulation eval.
// The simulator owns the environment; these helpers only summarize outcomes.

/** Clamp a synthetic probability away from impossible 0/1 endpoints. */
export function clampProbability(value: number): number {
  return Math.min(0.98, Math.max(0.02, value));
}

export function mean(values: readonly number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((total, value) => total + value, 0) / values.length;
}

export function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = values.slice().sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

export function brierScore(errors: readonly number[]): number {
  return mean(errors.map((error) => error * error));
}

/**
 * Exact Poisson-binomial tail for a fixed exam sample. This is the hidden
 * "true pass probability": the chance of reaching the pass mark if the sampled
 * items were answered from the learner's current hidden knowledge.
 */
export function passProbability(
  probabilities: readonly number[],
  passMark: number,
): number {
  if (passMark <= 0) return 1;
  if (passMark > probabilities.length) return 0;

  let distribution = [1];
  for (const raw of probabilities) {
    const probability = clampProbability(raw);
    const next = new Array<number>(distribution.length + 1).fill(0);
    for (let correct = 0; correct < distribution.length; correct += 1) {
      next[correct] += distribution[correct] * (1 - probability);
      next[correct + 1] += distribution[correct] * probability;
    }
    distribution = next;
  }

  let total = 0;
  for (let correct = passMark; correct < distribution.length; correct += 1) {
    total += distribution[correct];
  }
  return clampProbability(total);
}

export function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
