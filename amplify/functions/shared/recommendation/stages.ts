// F-17 PLAN-REC-01 PR-07: stage machine with hysteresis and overlays.

import {
  BREAK_DAYS,
  COVERAGE_FOUNDATION,
  READY_ENTRY,
  READY_STAY,
  REHEARSING_CONFIDENCE,
  REHEARSING_READY,
  REHEARSING_STAY,
} from './params';
import type {
  AggregateResult,
  LearnerSnapshot,
  LearningMotivation,
  PacingResult,
  ReadinessResult,
  StageId,
  StageOverlay,
  StageResult,
} from './types';

export interface StageEntryFacts {
  aggregate: AggregateResult;
  readiness: ReadinessResult;
  motivation: LearningMotivation | null;
  recentPassingMock: boolean;
}

export interface StageFacts extends StageEntryFacts {
  pacing: PacingResult;
  mockCompletedSincePrevious: boolean;
  previousStage: StageId | null;
  previousReadiness?: number | null;
  enteredAt?: string;
  recentMockResults?: Array<{ thresholdReached: boolean }>;
}

const ORDER: Record<StageId, number> = {
  profile_only: 0,
  foundation: 1,
  building: 2,
  rehearsing: 3,
  ready: 4,
};

export function stageOrder(stage: StageId): number {
  return ORDER[stage];
}

function rehearsingThreshold(motivation: LearningMotivation | null): number {
  return motivation === 'build_confidence' ? REHEARSING_CONFIDENCE : REHEARSING_READY;
}

export function meetsEntry(stage: StageId, facts: StageEntryFacts): boolean {
  const probability = facts.readiness.probability;
  switch (stage) {
    case 'profile_only':
      return false;
    case 'foundation':
      return facts.aggregate.overall.coverage < COVERAGE_FOUNDATION || !facts.readiness.sufficient;
    case 'building':
      return facts.readiness.sufficient && probability !== null && probability < REHEARSING_READY;
    case 'rehearsing':
      return facts.readiness.sufficient
        && probability !== null
        && probability >= rehearsingThreshold(facts.motivation);
    case 'ready':
      return facts.readiness.sufficient
        && probability !== null
        && probability >= READY_ENTRY
        && facts.recentPassingMock;
  }
}

function candidateStage(snapshot: LearnerSnapshot, facts: StageEntryFacts): StageId {
  if (snapshot.gradedAnswers.length === 0 && facts.aggregate.overall.distinctItemsSeen === 0) {
    return 'profile_only';
  }
  if (meetsEntry('ready', facts)) return 'ready';
  if (meetsEntry('rehearsing', facts)) return 'rehearsing';
  if (meetsEntry('building', facts)) return 'building';
  return 'foundation';
}

function previousMetEntry(stage: StageId, facts: StageFacts): boolean {
  const probability = facts.previousReadiness ?? null;
  if (probability === null) return false;
  switch (stage) {
    case 'building':
      return probability < REHEARSING_READY;
    case 'rehearsing':
      return probability >= rehearsingThreshold(facts.motivation);
    case 'ready':
      return probability >= READY_ENTRY && facts.recentPassingMock;
    default:
      return false;
  }
}

function overlaysFor(facts: Pick<StageFacts, 'pacing' | 'aggregate'>): StageOverlay[] {
  const overlays: StageOverlay[] = [];
  if (facts.pacing.urgency === 'final_week') overlays.push('final_week');
  const days = facts.pacing.daysSinceLastActivity;
  if (days !== null && days >= BREAK_DAYS) overlays.push('returning');
  return overlays;
}

export function computeStage(snapshot: LearnerSnapshot, facts: StageFacts): StageResult {
  const withoutPrevious = {
    aggregate: facts.aggregate,
    readiness: facts.readiness,
    pacing: facts.pacing,
    motivation: facts.motivation,
    recentPassingMock: facts.recentPassingMock,
    mockCompletedSincePrevious: facts.mockCompletedSincePrevious,
  };
  const candidate = candidateStage(snapshot, withoutPrevious);
  const previous = facts.previousStage;
  let stage = candidate;

  if (previous !== null && candidate !== previous) {
    if (stageOrder(candidate) < stageOrder(previous)) {
      const staysReady = previous === 'ready'
        && (facts.readiness.probability ?? 0) >= READY_STAY
        && !(facts.recentMockResults?.length === 2
          && facts.recentMockResults.every((result) => !result.thresholdReached));
      const staysRehearsing = previous === 'rehearsing'
        && (facts.readiness.probability ?? 0) >= REHEARSING_STAY;
      if (!staysReady && !staysRehearsing) stage = candidate;
      else stage = previous;
    } else if (!facts.mockCompletedSincePrevious && !previousMetEntry(candidate, facts)) {
      stage = previous;
    }
  }

  return {
    id: stage,
    enteredAt: stage === previous && facts.enteredAt ? facts.enteredAt : snapshot.now,
    overlays: overlaysFor(withoutPrevious),
  };
}
