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

/** One clean first try: attempt 1, no hint, not re-asked. */
export function isCleanFirstTry(answer: GradedAnswer): boolean {
  return answer.attemptNumber === 1 && answer.usedHint === false && answer.reasked !== true;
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
  const answers = snapshot.gradedAnswers;
  const count = answers.length;

  // Group by ISO timestamp first: canonical UTC strings sort chronologically,
  // and this avoids a full N log N comparator over 5,000 rows on every call.
  const byTimestamp = new Map<string, number[]>();
  for (let index = 0; index < count; index += 1) {
    const createdAt = answers[index].createdAt;
    const group = byTimestamp.get(createdAt);
    if (group) group.push(index);
    else byTimestamp.set(createdAt, [index]);
  }
  const timestamps = [...byTimestamp.keys()].sort();
  const lastBySession = new Map<string, number>();
  const datesByTimestamp = new Map<string, string>();

  const result = new Array<Evidence>(count);
  let position = 0;
  for (const createdAt of timestamps) {
    const indices = byTimestamp.get(createdAt) ?? [];
    let localDay = datesByTimestamp.get(createdAt);
    if (localDay === undefined) {
      localDay = localDate(createdAt, snapshot.accountTimezone);
      datesByTimestamp.set(createdAt, localDay);
    }
    if (indices.length > 1) {
      indices.sort((left, right) => {
        const leftId = answers[left].itemId;
        const rightId = answers[right].itemId;
        return leftId < rightId ? -1 : leftId > rightId ? 1 : 0;
      });
    }
    const timestamp = toMillis(createdAt);

    for (const index of indices) {
      const answer = answers[index];
      const legacy = answer.attemptNumber === null;
      const unassisted = isUnassisted(answer, legacy);
      const y = answer.verdict === 'correct' ? 1 : answer.verdict === 'partial' ? 0.5 : 0;
      let w = baseWeight(answer.simulationMode, legacy, unassisted);

      if (answer.sessionId) {
        const key = `${answer.itemId}\u0000${answer.sessionId}`;
        const previous = lastBySession.get(key);
        if (previous !== undefined && timestamp - previous < CRAM_WINDOW_MIN * 60 * 1000) {
          w *= CRAM_FACTOR;
        }
        lastBySession.set(key, timestamp);
      }

      result[position] = {
        itemId: answer.itemId,
        t: answer.createdAt,
        localDate: localDay,
        y,
        w,
        mode: answer.simulationMode,
        unassisted,
        sessionId: answer.sessionId,
        legacy,
      };
      position += 1;
    }
  }
  return result;
}
