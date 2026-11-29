// F-17 PLAN-REC-01 PR-06: graded-answer rows become weighted evidence.

import {
  CRAM_FACTOR,
  CRAM_WINDOW_MIN,
  EVIDENCE_WEIGHT,
} from './params';
import { localDate, toMillis } from './time';
import type { Evidence, GradedAnswer, LearnerSnapshot, SimulationMode } from './types';

function baseWeight(mode: SimulationMode, legacy: boolean, unassisted: boolean): number {
  const weights = EVIDENCE_WEIGHT[mode];
  if (legacy) return weights.legacy;
  return unassisted ? weights.unassisted : weights.assisted;
}

function isUnassisted(answer: GradedAnswer, legacy: boolean): boolean {
  if (legacy) {
    // Standard turns never offer hints, so a pre-M2 Standard row still
    // measures unassisted knowledge.
    return answer.simulationMode === 'standard';
  }
  return answer.attemptNumber === 1 && answer.usedHint === false && answer.reasked !== true;
}

export function normalizeEvidence(snapshot: LearnerSnapshot): Evidence[] {
  const sorted = [...snapshot.gradedAnswers].sort((left, right) =>
    toMillis(left.createdAt) - toMillis(right.createdAt)
      || left.itemId.localeCompare(right.itemId));
  const lastBySession = new Map<string, string>();

  return sorted.map((answer) => {
    const legacy = answer.attemptNumber === null;
    const unassisted = isUnassisted(answer, legacy);
    const y = answer.verdict === 'correct' ? 1 : answer.verdict === 'partial' ? 0.5 : 0;
    const timestamp = toMillis(answer.createdAt);
    let w = baseWeight(answer.simulationMode, legacy, unassisted);

    if (answer.sessionId) {
      const key = `${answer.itemId}\u0000${answer.sessionId}`;
      const previous = lastBySession.get(key);
      if (previous && timestamp - toMillis(previous) < CRAM_WINDOW_MIN * 60 * 1000) {
        w *= CRAM_FACTOR;
      }
      lastBySession.set(key, answer.createdAt);
    }

    return {
      itemId: answer.itemId,
      t: answer.createdAt,
      localDate: localDate(answer.createdAt, snapshot.accountTimezone),
      y,
      w,
      mode: answer.simulationMode,
      unassisted,
      sessionId: answer.sessionId,
      legacy,
    };
  });
}
