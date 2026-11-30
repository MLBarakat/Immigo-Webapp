// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { buildWelcomeBannerPrompt, TurnInterpreterAdapter, type ModelComplete } from '../turn-interpreter';
import type { WelcomeBannerContext } from '../types';

describe('buildWelcomeBannerPrompt — user-type cases, text-only (no TTS hygiene)', () => {
  it('new-user case: no stats needed, instructs purpose + encouragement', () => {
    const ctx: WelcomeBannerContext = {
      isNewUser: true,
      isFirstVisitToday: true,
    };
    const { system, user } = buildWelcomeBannerPrompt(ctx);
    expect(system.toLowerCase()).toContain('new user');
    expect(system.toLowerCase()).toContain('purpose');
    expect(user).toContain('NEW USER');
    // Never spoken — must NOT carry the spoken-audio hygiene rules.
    expect(system).not.toContain('Polly');
    expect(system).not.toContain('parenthetical math');
  });

  it('first-visit-today case: includes lifetime stats and only the engine next step', () => {
    const ctx: WelcomeBannerContext = {
      isNewUser: false,
      isFirstVisitToday: true,
      lifetimeStats: {
        answered: 42,
        correct: 30,
        accuracyPct: 71,
        recentlyMissedQuestions: ['Name one power of the U.S. Congress.'],
      },
      nextStep: {
        title: 'Practice',
        reason: 'Keep your answers fresh with a short set.',
        sentence: 'Next step: Practice — Keep your answers fresh with a short set.',
        validatorToken: 'Practice',
        fallback: 'A good next step for you is Practice — Keep your answers fresh with a short set.',
      },
    };
    const { system, user } = buildWelcomeBannerPrompt(ctx);
    expect(system.toLowerCase()).toContain('returning user');
    expect(user).toContain('42 questions answered');
    expect(user).toContain('71% accuracy');
    expect(user).toContain('Title: "Practice"');
    expect(user).toContain('Reason: "Keep your answers fresh with a short set."');
    expect(user).not.toContain('recently missed questions');
    expect(user).not.toContain('Name one power of the U.S. Congress.');
  });

  it('returning user without missed questions still carries the engine next step', () => {
    const ctx: WelcomeBannerContext = {
      isNewUser: false,
      isFirstVisitToday: true,
      lifetimeStats: { answered: 5, correct: 5, accuracyPct: 100, recentlyMissedQuestions: [] },
      nextStep: {
        title: 'Study',
        reason: 'Work through the next questions in order.',
        sentence: 'Next step: Study — Work through the next questions in order.',
        validatorToken: 'Study',
        fallback: 'A good next step for you is Study — Work through the next questions in order.',
      },
    };
    const { user } = buildWelcomeBannerPrompt(ctx);
    expect(user).toContain('Title: "Study"');
    expect(user).not.toContain('No specific recently-missed questions on file.');
  });

  it('returning user who already practiced today gets the back-for-more case', () => {
    const ctx: WelcomeBannerContext = {
      isNewUser: false,
      isFirstVisitToday: false,
      lifetimeStats: { answered: 12, correct: 9, accuracyPct: 75, recentlyMissedQuestions: ['q-unused'] },
    };
    const { user } = buildWelcomeBannerPrompt(ctx);
    expect(user).toContain('RETURNING USER — BACK FOR MORE TODAY.');
    expect(user).toContain('12 questions answered');
    expect(user).toContain('75% accuracy');
    // The back-for-more branch intentionally omits the missed-question list.
    expect(user).not.toContain('q-unused');
    expect(user).not.toContain('No specific recently-missed questions on file.');
  });
});

describe('generateWelcomeBanner — robust fallback, never empty', () => {
  it('returns the model text when the call succeeds', async () => {
    const complete: ModelComplete = vi.fn(async () => 'Welcome! Ready to begin?');
    const adapter = new TurnInterpreterAdapter(complete);
    expect(await adapter.generateWelcomeBanner({ isNewUser: true, isFirstVisitToday: true })).toBe('Welcome! Ready to begin?');  });

  it('falls back to a non-empty NEW USER message when the model call throws', async () => {
    const complete: ModelComplete = vi.fn(async () => { throw new Error('fail'); });
    const adapter = new TurnInterpreterAdapter(complete);
    const text = await adapter.generateWelcomeBanner({ isNewUser: true, isFirstVisitToday: true });
    expect(text.length).toBeGreaterThan(0);
    expect(text.toLowerCase()).toContain('welcome');
  });

  it('falls back to a non-empty RETURNING USER message referencing real stats when the model call throws', async () => {
    const complete: ModelComplete = vi.fn(async () => { throw new Error('fail'); });
    const adapter = new TurnInterpreterAdapter(complete);
    const text = await adapter.generateWelcomeBanner({
      isNewUser: false,
      isFirstVisitToday: true,
      lifetimeStats: { answered: 10, correct: 8, accuracyPct: 80, recentlyMissedQuestions: [] },
    });
    expect(text).toContain('10 question');
    expect(text).toContain('80%');
  });

  it('accepts model prose only when it keeps the engine next-step label', async () => {
    const complete: ModelComplete = vi.fn(async () => 'Welcome back! Practice is a good place to keep going.');
    const adapter = new TurnInterpreterAdapter(complete);
    const text = await adapter.generateWelcomeBanner({
      isNewUser: false,
      isFirstVisitToday: true,
      nextStep: {
        title: 'Practice',
        reason: 'Keep your answers fresh with a short set.',
        sentence: 'Next step: Practice — Keep your answers fresh with a short set.',
        validatorToken: 'Practice',
        fallback: 'A good next step for you is Practice — Keep your answers fresh with a short set.',
      },
    });
    expect(text).toBe('Welcome back! Practice is a good place to keep going.');
  });

  it('rejects model prose that drifts to another recommendation and uses the deterministic fallback', async () => {
    const complete: ModelComplete = vi.fn(async () => 'Welcome back! Let us try Study today instead.');
    const adapter = new TurnInterpreterAdapter(complete);
    const text = await adapter.generateWelcomeBanner({
      isNewUser: false,
      isFirstVisitToday: true,
      nextStep: {
        title: 'Practice',
        reason: 'Keep your answers fresh with a short set.',
        sentence: 'Next step: Practice — Keep your answers fresh with a short set.',
        validatorToken: 'Practice',
        fallback: 'A good next step for you is Practice — Keep your answers fresh with a short set.',
      },
    });
    expect(text).toBe('A good next step for you is Practice — Keep your answers fresh with a short set.');
  });
});
