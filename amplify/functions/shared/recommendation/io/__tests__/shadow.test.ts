// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';

const mocks = vi.hoisted(() => ({
  buildLearnerSnapshot: vi.fn(),
  computePlan: vi.fn(),
  log: vi.fn(),
  warn: vi.fn(),
}));

vi.mock('../snapshotBuilder', () => ({ buildLearnerSnapshot: mocks.buildLearnerSnapshot }));
vi.mock('../../index', () => ({ computePlan: mocks.computePlan }));

import { getEngineMode, hashUserId, logLegacyGoalPath, logShadowDiff } from '../shadow';

describe('recommendation shadow instrumentation', () => {
  beforeEach(() => {
    delete process.env.RECOMMENDATION_ENGINE_MODE;
    mocks.buildLearnerSnapshot.mockReset().mockResolvedValue({ userId: 'user-1' });
    mocks.computePlan.mockReset().mockReturnValue({
      engineVersion: 'reco-1.0.0',
      primary: { type: 'start_mode', params: { mode: 'practice' } },
    });
    mocks.log.mockReset();
    mocks.warn.mockReset();
    vi.spyOn(console, 'log').mockImplementation(mocks.log);
    vi.spyOn(console, 'warn').mockImplementation(mocks.warn);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.RECOMMENDATION_ENGINE_MODE;
  });

  it('defaults an unrecognized mode to off', () => {
    expect(getEngineMode()).toBe('off');
    process.env.RECOMMENDATION_ENGINE_MODE = 'shadow';
    expect(getEngineMode()).toBe('shadow');
    process.env.RECOMMENDATION_ENGINE_MODE = 'on';
    expect(getEngineMode()).toBe('on');
    process.env.RECOMMENDATION_ENGINE_MODE = 'unexpected';
    expect(getEngineMode()).toBe('off');
  });

  it('logs only codes and a hashed user id in a shadow diff', async () => {
    process.env.RECOMMENDATION_ENGINE_MODE = 'shadow';
    const db = {} as Parameters<typeof logShadowDiff>[0]['db'];

    await logShadowDiff({
      db,
      userId: 'user-1',
      surface: 'item_selection',
      legacyChoice: 'start_mode:study',
      now: '2026-11-29T00:00:00.000Z',
    });

    expect(mocks.buildLearnerSnapshot).toHaveBeenCalledWith(db, 'user-1', '2026-11-29T00:00:00.000Z');
    expect(mocks.log).toHaveBeenCalledTimes(1);
    const line = String(mocks.log.mock.calls[0][0]);
    const record = JSON.parse(line.slice(line.indexOf('{')));
    expect(Object.keys(record).sort()).toEqual([
      'agree', 'engineChoice', 'engineVersion', 'legacyChoice', 'surface', 'userHash',
    ]);
    expect(record).toMatchObject({
      engineVersion: 'reco-1.0.0',
      surface: 'item_selection',
      legacyChoice: 'start_mode:study',
      engineChoice: 'start_mode:practice',
      agree: false,
    });
    expect(record.userHash).toBe(createHash('sha256').update('user-1').digest('hex'));
    expect(line).not.toContain('user-1');
    expect(line).not.toMatch(/profile|plan|question|transcript/i);
  });

  it('does no engine work when the mode is off', async () => {
    const db = {} as Parameters<typeof logShadowDiff>[0]['db'];

    await logShadowDiff({ db, userId: 'user-1', surface: 'mode_gate', legacyChoice: 'study' });
    expect(mocks.buildLearnerSnapshot).not.toHaveBeenCalled();
    expect(mocks.log).not.toHaveBeenCalled();
  });

  it('logs a privacy-safe legacy goal path event outside off mode', () => {
    logLegacyGoalPath('user-1');
    expect(mocks.log).not.toHaveBeenCalled();

    process.env.RECOMMENDATION_ENGINE_MODE = 'shadow';
    logLegacyGoalPath('user-1');
    expect(mocks.log).toHaveBeenCalledTimes(1);
    const line = String(mocks.log.mock.calls[0][0]);
    const record = JSON.parse(line.slice(line.indexOf('{')));
    expect(record).toEqual({ event: 'legacy_goal_path', userHash: hashUserId('user-1') });
    expect(line).not.toContain('user-1');
  });
});
