// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import {
  buildCompletionSummaryPrompt,
  buildProgressQueryPrompt,
  buildTurnPrompt,
  parseInterpretation,
  TurnInterpreterAdapter,
  type CompletionSummaryFacts,
  type ModelComplete,
} from '../turn-interpreter';
import type { CivicsItem } from '../types';

const cabinet: CivicsItem = {
  id: 'q-cabinet',
  question: 'Name two Cabinet-level positions.',
  kind: 'static',
  acceptableAnswers: ['Secretary of State', 'Secretary of Defense'],
};

describe('buildTurnPrompt — new intents recognized', () => {
  it('parseInterpretation accepts "repeat" and "hint"', () => {
    expect(parseInterpretation('{"intent":"repeat","targetItemId":null,"grade":null,"reply":"ok"}')?.intent).toBe('repeat');
    expect(parseInterpretation('{"intent":"hint","targetItemId":null,"grade":null,"reply":"clue"}')?.intent).toBe('hint');
  });

  it('the system prompt documents repeat and hint so the model can choose them', () => {
    const { system } = buildTurnPrompt({ askedItem: cabinet }, 'can you say that again');
    expect(system).toContain('repeat:');
    expect(system).toContain('hint:');
  });
});

describe('buildTurnPrompt — content gap fixes are actually present', () => {
  it('instructs multi-part handling (partial + ask for the rest, no spoiling)', () => {
    const { system } = buildTurnPrompt({ askedItem: cabinet }, 'vice president');
    expect(system.toLowerCase()).toContain('multi-part');
    expect(system.toLowerCase()).toContain('partial');
    expect(system.toLowerCase()).toContain('do not reveal');
  });

  it('instructs explicit give-up handling (state the answer, do not loop)', () => {
    const { system } = buildTurnPrompt({ askedItem: cabinet }, "i don't know");
    expect(system.toLowerCase()).toContain('give-up');
    expect(system.toLowerCase()).toContain('state the correct answer');
  });

  it('instructs ASR/accent tolerance for matchedAnswer extraction', () => {
    const { system } = buildTurnPrompt({ askedItem: cabinet }, 'bill of rite');
    expect(system.toLowerCase()).toContain('phonetically close');
  });

  it('instructs bilingual code-switching handling', () => {
    const { system } = buildTurnPrompt({ askedItem: cabinet }, 'la constitución');
    expect(system.toLowerCase()).toContain('bilingual');
    expect(system.toLowerCase()).toContain('english');
  });

  it('clarifies the representative question with the approved state-level wording', () => {
    const representative: CivicsItem = {
      id: 'q-029',
      question: 'Name your U.S. representative.',
      kind: 'dynamic',
      acceptableAnswers: ['Barry Moore', 'Shomari Figures'],
    };
    const { system } = buildTurnPrompt({ askedItem: representative }, 'which representative do you mean?');
    expect(system).toContain('a U.S. representative from your state');
    expect(system).toContain('Any current House member from the learner’s state is accepted');
    expect(system).not.toContain('from your district');
  });

  it('does not add the representative clarification to unrelated questions', () => {
    const { system } = buildTurnPrompt({ askedItem: cabinet }, 'vice president');
    expect(system).not.toContain('a U.S. representative from your state');
  });

  it('requires acknowledging every matched idea in multi-idea answers', () => {
    const { system } = buildTurnPrompt({ askedItem: cabinet }, 'secretary of state and secretary of defense');
    expect(system.toLowerCase()).toContain('acknowledge every matched idea');
    expect(system.toLowerCase()).toContain('do not single out only the first');
  });

  it('includes TTS/Polly hygiene rules (speakable text, natural dates and symbols, sentence cap)', () => {
    const { system } = buildTurnPrompt({ askedItem: cabinet }, 'x');
    expect(system.toLowerCase()).toContain('markdown');
    expect(system).toContain('parenthetical math');
    expect(system.toLowerCase()).toContain('dates');
    expect(system.toLowerCase()).toContain('symbols');
    expect(system).toMatch(/2-3 spoken sentences/);
  });

  it('allows light display structure while requiring speech to survive sanitization', () => {
    const { system } = buildTurnPrompt({ askedItem: cabinet }, 'x');
    expect(system.toLowerCase()).toContain('bullet');
    expect(system.toLowerCase()).toContain('sanitized');
    expect(system.toLowerCase()).toContain('sounds natural when markdown punctuation is removed');
  });
});

describe('buildCompletionSummaryPrompt — deterministic scores, qualitative coaching', () => {
  const facts: CompletionSummaryFacts = {
    correct: 12,
    incorrect: 3,
    total: 15,
    accuracyPercent: 80,
    passAt: 12,
    passedAtQuestion: 15,
    thresholdReached: true,
  };

  it('asks for exactly one formal-but-warm sentence and never repeats the numbers', () => {
    const { system, user } = buildCompletionSummaryPrompt(facts, 'English');
    expect(system).toContain('exactly one');
    expect(system.toLowerCase()).toContain('formal');
    expect(system.toLowerCase()).toContain('warm');
    expect(system.toLowerCase()).toContain('do not include any numbers');
    expect(system.toLowerCase()).toContain('do not state whether the learner passed or failed');
    expect(system.toLowerCase()).toContain('do not recommend');
    expect(user).toContain('Incorrect answers: 3');
    expect(user).toContain('Passed at question: 15');
    expect(user).not.toContain('Recommended next step');
    expect(user).not.toContain('Practice Mode');
  });

  it('omits the pass point when the threshold was not reached', () => {
    const { user } = buildCompletionSummaryPrompt({
      ...facts,
      correct: 8,
      incorrect: 4,
      total: 12,
      passedAtQuestion: null,
      thresholdReached: false,
    }, 'English');
    expect(user).toContain('Incorrect answers: 4');
    expect(user).toContain('Threshold reached: no');
    expect(user).not.toContain('Passed at question');
  });
});

describe('buildProgressQueryPrompt — mode-specific progress, no prediction', () => {
  it('keeps Standard progress deterministic and never predicts a result', () => {
    expect(buildProgressQueryPrompt('facts', 'How am I doing?', undefined, 'standard').system)
      .toContain('Never predict pass or fail, and never say the user passed or failed.');
  });

  it('grounds Practice progress in activity and the Weekly Learning Goal', () => {
    expect(buildProgressQueryPrompt('facts', 'How am I doing?', undefined, 'practice').system)
      .toContain('the next ten-answer milestone, and the Weekly Learning Goal');
  });

  it('T2.13 uses Interview Simulation and Weekly Learning Goal instead of retired wording', () => {
    const standard = buildProgressQueryPrompt('facts', 'How am I doing?', undefined, 'standard').system;
    expect(standard).toContain('This is Interview Simulation progress.');
    expect(standard).not.toMatch(/standard interview|graded[- ]answer/i);

    const practice = buildProgressQueryPrompt('facts', 'How am I doing?', undefined, 'practice').system;
    expect(practice).toContain('Weekly Learning Goal');
    expect(practice).not.toMatch(/standard interview|graded[- ]answer/i);

    const completion = buildCompletionSummaryPrompt({
      correct: 12,
      incorrect: 3,
      total: 15,
      accuracyPercent: 80,
      passAt: 12,
      passedAtQuestion: 15,
      thresholdReached: true,
    }).system;
    expect(completion).toContain('closing an Interview Simulation');
    expect(completion).not.toMatch(/standard interview|graded[- ]answer/i);
  });

  it('grounds Study progress in sequential bank position', () => {
    expect(buildProgressQueryPrompt('facts', 'How am I doing?', undefined, 'study').system)
      .toContain("the learner's position in the sequential question bank");
  });

  it('does not use mode-specific progress copy without a mode', () => {
    expect(buildProgressQueryPrompt('facts', 'How am I doing?').system).not.toContain('This is Practice Mode progress.');
  });
});

describe('answerProgressQuery — server-owned next step', () => {
  const nextStep = 'Next step: Practice — Keep your answers fresh with a short set.';

  it('appends the engine sentence after generated progress prose', async () => {
    const complete: ModelComplete = vi.fn(async () => 'Here is your progress.');
    const adapter = new TurnInterpreterAdapter(complete);

    const text = await adapter.answerProgressQuery(
      'facts',
      'How am I doing?',
      undefined,
      'practice',
      'fallback',
      nextStep,
    );

    expect(text).toBe(`Here is your progress. ${nextStep}`);
  });

  it('appends the engine sentence after the deterministic fallback', async () => {
    const complete: ModelComplete = vi.fn(async () => { throw new Error('model unavailable'); });
    const adapter = new TurnInterpreterAdapter(complete);

    const text = await adapter.answerProgressQuery(
      'facts',
      'How am I doing?',
      undefined,
      'practice',
      'fallback',
      nextStep,
    );

    expect(text).toBe(`fallback ${nextStep}`);
  });
});
