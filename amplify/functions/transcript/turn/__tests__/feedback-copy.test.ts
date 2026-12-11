// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  applyVerdictPrefix,
  feedbackFallback,
  guardStandardReply,
  practiceFirstQuestion,
  questionTransition,
} from '../feedback-copy';
import type { OnboardingLanguage } from '../mode-onboarding';

const languages: OnboardingLanguage[] = ['en-US', 'es-ES', 'fr-FR', 'ar-SA'];

describe('feedbackFallback (F11 verdict-aware fallbacks)', () => {
  it('teaches the first acceptable answer for a Standard incorrect answer', () => {
    expect(feedbackFallback({
      verdict: 'incorrect',
      mode: 'standard',
      answer: 'Freedom of speech',
      language: 'en-US',
    })).toBe("One correct answer is Freedom of speech. Let's continue.");
  });

  it('uses the Study review line instead of duplicating the answer list', () => {
    const copy = feedbackFallback({
      verdict: 'incorrect',
      mode: 'study',
      answer: 'Freedom of speech',
      language: 'en-US',
    });
    expect(copy).toBe("Good effort. Let's review the answer.");
    expect(copy).not.toContain('Freedom of speech');
  });

  it('uses the dynamic fallback when no acceptable answer is available', () => {
    expect(feedbackFallback({
      verdict: 'incorrect',
      mode: 'standard',
      answer: null,
      language: 'en-US',
    })).toBe("Thanks for your answer. Let's continue.");
  });

  it('uses a distinct line for correct and partial verdicts', () => {
    expect(feedbackFallback({ verdict: 'correct', mode: 'standard', language: 'en-US' }))
      .toBe("That's correct. Let's continue.");
    expect(feedbackFallback({ verdict: 'partial', mode: 'standard', language: 'en-US' }))
      .toBe("Good start. Let's continue.");
    expect(feedbackFallback({ verdict: null, mode: 'standard', language: 'en-US' }))
      .toBe("Thanks for your answer. Let's continue.");
  });

  it('localizes every fallback in all four supported locales', () => {
    const english = feedbackFallback({
      verdict: 'incorrect', mode: 'standard', answer: 'Republic', language: 'en-US',
    });
    for (const language of languages) {
      const copy = feedbackFallback({
        verdict: 'incorrect', mode: 'standard', answer: 'Republic', language,
      });
      expect(copy.length).toBeGreaterThan(0);
      expect(copy).toContain('Republic');
      if (language !== 'en-US') expect(copy).not.toBe(english);
      if (language === 'ar-SA') expect(copy).toMatch(/[\u0600-\u06FF]/);
    }
  });
});

describe('applyVerdictPrefix (F19 verdict consistency)', () => {
  it('uses mode-specific prefixes and strips a duplicate model acknowledgment', () => {
    expect(applyVerdictPrefix(
      "That's correct. The Constitution is the supreme law.",
      'correct',
      'standard',
      'en-US',
    )).toBe('Correct. The Constitution is the supreme law.');
    expect(applyVerdictPrefix(
      "That's correct. The Constitution is the supreme law.",
      'correct',
      'practice',
      'en-US',
    )).toBe("That's correct. The Constitution is the supreme law.");
    expect(applyVerdictPrefix(
      'Not quite. The answer is the Constitution.',
      'incorrect',
      'practice',
      'en-US',
    )).toBe('Not quite. The answer is the Constitution.');
    // A feedback string that is only an acknowledgment still gets exactly one prefix.
    expect(applyVerdictPrefix('Correct.', 'correct', 'standard', 'en-US')).toBe('Correct.');
    expect(applyVerdictPrefix('Incorrect.', 'incorrect', 'standard', 'en-US')).toBe('Incorrect.');
  });

  it('localizes the prefix and strips a localized duplicate acknowledgment', () => {
    expect(applyVerdictPrefix('Es correcto. Continuemos.', 'correct', 'practice', 'es-ES'))
      .toBe('Es correcto. Continuemos.');
    expect(applyVerdictPrefix('Muy bien. Continuemos.', 'correct', 'standard', 'es-ES'))
      .toBe('Correcto. Continuemos.');
    expect(applyVerdictPrefix('Bonne réponse. Continuez.', 'correct', 'study', 'fr-FR'))
      .toBe('C’est exact. Continuez.');
    expect(applyVerdictPrefix('إجابة صحيحة. لنواصل.', 'correct', 'practice', 'ar-SA'))
      .toBe('هذا صحيح. لنواصل.');
  });

  it('leaves non-committed feedback unchanged', () => {
    expect(applyVerdictPrefix('Take your time.', null, 'practice', 'en-US'))
      .toBe('Take your time.');
    expect(applyVerdictPrefix('', 'partial', 'study', 'en-US'))
      .toBe('');
  });
});

describe('questionTransition (F11 mode-specific lead-ins)', () => {
  it('keeps the Standard lead-in fixed and the official question in English', () => {
    expect(questionTransition('standard', { id: 'q-001', question: 'What is the capital?' }, 'en-US'))
      .toBe('Next question: What is the capital?');
    expect(questionTransition('standard', { id: 'q-001', question: 'What is the capital?' }, 'es-ES'))
      .toBe('Siguiente pregunta: What is the capital?');
  });

  it('rotates Practice between two stable variants chosen by question id', () => {
    const first = questionTransition('practice', { id: 'q-a', question: 'Question?' }, 'en-US');
    const second = questionTransition('practice', { id: 'q-b', question: 'Question?' }, 'en-US');

    expect(first).toBe('Next one: Question?');
    expect(second).toBe("Here's the next one: Question?");
    expect(questionTransition('practice', { id: 'q-a', question: 'Question?' }, 'en-US')).toBe(first);
  });

  it('localizes the Practice lead-ins without translating the question', () => {
    const copy = questionTransition('practice', { id: 'q-a', question: 'What is the capital?' }, 'fr-FR');
    expect(copy).toMatch(/^(La suivante|Voici la suivante) : What is the capital\?$/);
  });

  it('numbers the next question in the learner locale', () => {
    expect(questionTransition('standard', { id: 'q-001', question: 'What is the capital?' }, 'en-US', 2))
      .toBe('Question 2: What is the capital?');
    expect(questionTransition('practice', { id: 'q-001', question: 'What is the capital?' }, 'es-ES', 7))
      .toBe('Pregunta 7: What is the capital?');
    expect(questionTransition('standard', { id: 'q-001', question: 'What is the capital?' }, 'fr-FR', 4))
      .toBe('Question 4 : What is the capital?');
  });
});

describe('practiceFirstQuestion (F5 localized Practice framing)', () => {
  it('localizes the first-question prefix and keeps the question English', () => {
    expect(practiceFirstQuestion('What is the capital?', 'en-US'))
      .toBe('The first question is: What is the capital?');
    expect(practiceFirstQuestion('What is the capital?', 'es-ES'))
      .toBe('La primera pregunta es: What is the capital?');
    expect(practiceFirstQuestion('What is the capital?', 'ar-SA'))
      .toMatch(/^السؤال الأول هو: What is the capital\?$/);
  });
});

describe('guardStandardReply (C-2, C-3 officer answer guard)', () => {
  const answers = ['Republic', 'Constitution-based federal republic'];

  it('replaces a reply that states an acceptable answer, ignoring case and diacritics', () => {
    expect(guardStandardReply('The answer is a REPUBLIC.', answers, 'en-US')).toEqual({
      text: 'Thank you.',
      guarded: true,
      reason: 'acceptable_answer',
    });
    expect(guardStandardReply('La réponse est une république.', ['république'], 'fr-FR')).toEqual({
      text: 'Merci.',
      guarded: true,
      reason: 'acceptable_answer',
    });
  });

  it('matches multi-word and initialism answers by token sequence', () => {
    expect(guardStandardReply(
      'It is a constitution based federal republic.',
      ['Constitution-based federal republic'],
      'en-US',
    ).guarded).toBe(true);
    expect(guardStandardReply(
      'The U.S. Constitution is the answer.',
      ['(U.S.) Constitution'],
      'en-US',
    ).guarded).toBe(true);
    expect(guardStandardReply(
      'Washington DC is the capital.',
      ['Washington, D.C.'],
      'en-US',
    ).guarded).toBe(true);
  });

  it('does not match an answer that is only part of a longer token', () => {
    expect(guardStandardReply('Many Republicans agree.', ['Republic'], 'en-US')).toEqual({
      text: 'Many Republicans agree.',
      guarded: false,
      reason: null,
    });
  });

  it('replaces a reply longer than 25 words', () => {
    const exactlyTwentyFive = Array.from({ length: 25 }, () => 'kindly').join(' ');
    expect(guardStandardReply(exactlyTwentyFive, answers, 'en-US').guarded).toBe(false);
    const twentySix = `${exactlyTwentyFive} kindly`;
    expect(guardStandardReply(twentySix, answers, 'en-US')).toEqual({
      text: 'Thank you.',
      guarded: true,
      reason: 'too_long',
    });
  });

  it('localizes the deterministic acknowledgment in all four locales', () => {
    expect(guardStandardReply('The answer is Republic.', answers, 'es-ES').text).toBe('Gracias.');
    expect(guardStandardReply('The answer is Republic.', answers, 'fr-FR').text).toBe('Merci.');
    expect(guardStandardReply('The answer is Republic.', answers, 'ar-SA').text).toMatch(/[\u0600-\u06FF]/);
  });

  it('leaves a short answer-free reply untouched', () => {
    expect(guardStandardReply('Thanks for your answer.', answers, 'en-US')).toEqual({
      text: 'Thanks for your answer.',
      guarded: false,
      reason: null,
    });
  });
});
