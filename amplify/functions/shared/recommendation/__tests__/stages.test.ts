// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { computeStage, meetsEntry, stageOrder } from '../stages';
import { readinessFixture, pacingFixture, snapshot, stageAggregateFixture } from './fixtures';
import type { ReadinessResult } from '../types';

describe('recommendation stages', () => {
  const noAnswers = stageAggregateFixture({ distinctItemsSeen: 0, coverage: 0 });

  it('pins the stage order', () => {
    expect(stageOrder('profile_only')).toBeLessThan(stageOrder('foundation'));
    expect(stageOrder('foundation')).toBeLessThan(stageOrder('building'));
    expect(stageOrder('building')).toBeLessThan(stageOrder('rehearsing'));
    expect(stageOrder('rehearsing')).toBeLessThan(stageOrder('ready'));
  });

  it('selects each stage from its entry criteria', () => {
    expect(computeStage(
      snapshot(),
      {
        aggregate: noAnswers,
        readiness: readinessFixture({ sufficient: false }),
        pacing: pacingFixture(),
        motivation: 'pass_interview',
        recentPassingMock: false,
        mockCompletedSincePrevious: false,
        previousStage: null,
      },
    ).id).toBe('profile_only');

    expect(computeStage(
      snapshot(),
      {
        aggregate: stageAggregateFixture({ distinctItemsSeen: 10, coverage: 0.2 }),
        readiness: readinessFixture({ sufficient: false }),
        pacing: pacingFixture(),
        motivation: 'pass_interview',
        recentPassingMock: false,
        mockCompletedSincePrevious: false,
        previousStage: null,
      },
    ).id).toBe('foundation');

    expect(computeStage(
      snapshot(),
      {
        aggregate: stageAggregateFixture({ distinctItemsSeen: 40, coverage: 0.5 }),
        readiness: readinessFixture({ probability: 0.5 }),
        pacing: pacingFixture(),
        motivation: 'pass_interview',
        recentPassingMock: false,
        mockCompletedSincePrevious: false,
        previousStage: null,
      },
    ).id).toBe('building');

    expect(computeStage(
      snapshot(),
      {
        aggregate: stageAggregateFixture({ distinctItemsSeen: 60, coverage: 0.7 }),
        readiness: readinessFixture({ probability: 0.65 }),
        pacing: pacingFixture(),
        motivation: 'pass_interview',
        recentPassingMock: false,
        mockCompletedSincePrevious: false,
        previousStage: null,
      },
    ).id).toBe('rehearsing');

    expect(computeStage(
      snapshot(),
      {
        aggregate: stageAggregateFixture({ distinctItemsSeen: 80, coverage: 0.8 }),
        readiness: readinessFixture({ probability: 0.92 }),
        pacing: pacingFixture(),
        motivation: 'pass_interview',
        recentPassingMock: true,
        mockCompletedSincePrevious: false,
        previousStage: null,
      },
    ).id).toBe('ready');
  });

  it('allows the confidence motivation to enter rehearsing at 0.50', () => {
    const stage = computeStage(
      snapshot(),
      {
        aggregate: stageAggregateFixture({ distinctItemsSeen: 60, coverage: 0.7 }),
        readiness: readinessFixture({ probability: 0.5 }),
        pacing: pacingFixture(),
        motivation: 'build_confidence',
        recentPassingMock: false,
        mockCompletedSincePrevious: false,
        previousStage: null,
      },
    );
    expect(stage.id).toBe('rehearsing');
  });

  it('requires confirmation for upward moves and applies downward moves immediately', () => {
    const base = {
      aggregate: stageAggregateFixture({ distinctItemsSeen: 60, coverage: 0.7 }),
      readiness: readinessFixture({ probability: 0.65 }),
      pacing: pacingFixture(),
      motivation: 'pass_interview' as const,
      recentPassingMock: false,
    };

    const blocked = computeStage(
      snapshot(),
      { ...base, previousStage: 'building', mockCompletedSincePrevious: false },
    );
    expect(blocked.id).toBe('building');

    const confirmed = computeStage(
      snapshot(),
      { ...base, previousStage: 'rehearsing', mockCompletedSincePrevious: false },
    );
    expect(confirmed.id).toBe('rehearsing');

    const afterMock = computeStage(
      snapshot(),
      { ...base, previousStage: 'building', mockCompletedSincePrevious: true },
    );
    expect(afterMock.id).toBe('rehearsing');

    const down = computeStage(
      snapshot(),
      {
        ...base,
        readiness: readinessFixture({ probability: 0.2 }),
        previousStage: 'ready',
        mockCompletedSincePrevious: false,
      },
    );
    expect(down.id).toBe('building');
  });

  it('carries enteredAt while unchanged and applies overlays', () => {
    const previous = { stage: 'building' as const, createdAt: '2026-11-20T12:00:00.000Z' };
    const base = {
      aggregate: stageAggregateFixture({ distinctItemsSeen: 40, coverage: 0.5 }),
      readiness: readinessFixture({ probability: 0.5 }),
      pacing: pacingFixture(),
      motivation: 'pass_interview' as const,
      recentPassingMock: false,
      previousStage: previous.stage,
      mockCompletedSincePrevious: false,
      enteredAt: previous.createdAt,
    };
    const unchanged = computeStage(
      snapshot(),
      base,
    );
    expect(unchanged.enteredAt).toBe(previous.createdAt);

    const overlaid = computeStage(
      snapshot(),
      {
        ...base,
        pacing: pacingFixture({ urgency: 'final_week', daysSinceLastActivity: 9 }),
      },
    );
    expect(overlaid.overlays).toEqual(['final_week', 'returning']);
  });

  it('exports an entry predicate for the hysteresis confirmation rule', () => {
    const readiness: ReadinessResult = readinessFixture({ probability: 0.65 });
    expect(meetsEntry('rehearsing', {
      aggregate: stageAggregateFixture({ distinctItemsSeen: 60, coverage: 0.7 }),
      readiness,
      motivation: 'pass_interview',
      recentPassingMock: false,
    })).toBe(true);
  });
});
