import { describe, expect, it } from 'vitest';
import { classifyPlaybackSpeech, type SpeechEvidence } from '../../src/utils/bargeIn';
import {
  ECHO_DEGRADATION_LEVELS,
  GENUINE_INTERRUPTIONS,
  createSeededRandom,
  degradeEchoTranscript,
  loadCivicsBankItems,
  type EchoDegradationLevel,
} from '../fixtures/echoTranscriptDegradation';

// F-03: the assistant must never treat its own voice as the learner. These
// tests run the production classifier over every tracked civics question, with
// the transcript degraded the way a speaker-to-mic path degrades it.

const items = loadCivicsBankItems();
// Substituted words come from the questions plus words a recognizer commonly
// produces from noise, including words that also open a spoken request
// ("please", "sorry", "can you"): one misheard word must not turn echo into an interruption.
const vocabulary = [
  ...new Set(items.flatMap((item) => item.question.toLowerCase().match(/[a-z']+/g) ?? [])),
  'please', 'sorry', 'pardon', 'repeat', 'could', 'would', 'want', 'need', 'let',
];
const SEEDS_PER_ITEM = 6;

// What the assistant says is rarely the bare question: it is feedback plus the
// next question. Echo detection has to hold for both shapes.
const SPOKEN_SHAPES: ReadonlyArray<(question: string) => string> = [
  (question) => question,
  (question) => `That is correct. Here is your next question. ${question}`,
];

function echoRecall(level: EchoDegradationLevel, evidence: SpeechEvidence = 'committed'): { missed: string[]; total: number } {
  const missed: string[] = [];
  let total = 0;
  items.forEach((item, itemIndex) => {
    SPOKEN_SHAPES.forEach((shape, shapeIndex) => {
      const spoken = shape(item.question);
      for (let seed = 0; seed < SEEDS_PER_ITEM; seed += 1) {
        const random = createSeededRandom(itemIndex * 1000 + shapeIndex * 100 + seed);
        const heard = degradeEchoTranscript(spoken, ECHO_DEGRADATION_LEVELS[level], random, vocabulary);
        total += 1;
        if (classifyPlaybackSpeech(heard, [spoken], evidence) === 'interrupt') missed.push(`${item.id}: "${heard}"`);
      }
    });
  });
  return { missed, total };
}

describe('playback echo classification over the civics bank', () => {
  it.each([
    ['light', 0.99],
    ['moderate', 0.97],
    ['heavy', 0.85],
  ] as const)('never mistakes %s-degraded echo of the assistant for an interruption (recall >= %s)', (level, floor) => {
    const { missed, total } = echoRecall(level);
    const recall = 1 - missed.length / total;
    expect(recall, `missed examples:\n${missed.slice(0, 12).join('\n')}`).toBeGreaterThanOrEqual(floor);
  });

  it.each(['please', 'sorry', 'pardon', 'repeat', 'can you', 'let me'])(
    'one misheard "%s" inside the assistant\'s own words never makes it an interruption',
    (intrusion) => {
      const interrupted: string[] = [];
      items.forEach((item, itemIndex) => {
        const words = item.question.split(/\s+/);
        const at = 1 + (itemIndex % Math.max(1, words.length - 1));
        const heard = [...words.slice(0, at), intrusion, ...words.slice(at)].join(' ');
        if (classifyPlaybackSpeech(heard, [item.question]) === 'interrupt') interrupted.push(`${item.id}: "${heard}"`);
      });
      expect(interrupted).toEqual([]);
    },
  );

  // Some answers reuse the question's own words ("the Vice President" answers a
  // question that says "the Vice President"). By text alone they are the same
  // sound as echo, so the contract is a bound on how much real speech is held
  // back while the assistant talks, not zero. Measured at 2.4% (16 of 677
  // accepted answers; the previous rule held back 14). A looser echo rule that
  // raised this past the bound would make barge-in feel dead.
  it('holds back at most 3% of genuine learner answers as echo', () => {
    const heldBack: string[] = [];
    let total = 0;
    for (const item of items) {
      for (const answer of item.answers) {
        total += 1;
        if (classifyPlaybackSpeech(answer, [item.question]) !== 'interrupt') heldBack.push(`${item.id}: "${answer}"`);
      }
    }
    expect(heldBack.length / total, `held back:\n${heldBack.join('\n')}`).toBeLessThanOrEqual(0.03);
  });

  it('lets a genuine interruption through over any assistant question', () => {
    const swallowed: string[] = [];
    for (const item of items) {
      const spoken = item.question.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ');
      for (const phrase of GENUINE_INTERRUPTIONS) {
        // A question that itself says the phrase is a verbatim echo, not an interruption.
        if (spoken.includes(phrase.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').trim())) continue;
        if (classifyPlaybackSpeech(phrase, [item.question]) !== 'interrupt') swallowed.push(`${item.id}: "${phrase}"`);
      }
    }
    expect(swallowed).toEqual([]);
  });

  // Native recognition streams revisable guesses, and the barge-in hold (0-150 ms)
  // is shorter than a recognizer takes to correct itself. Interim text therefore
  // gets the lenient echo rule; the verified transcript is judged strictly later.
  describe('while the transcript is still an interim guess', () => {
    it.each([
      ['light', 0.99],
      ['moderate', 0.99],
      ['heavy', 0.97],
    ] as const)('never mistakes %s-degraded echo for an interruption (recall >= %s)', (level, floor) => {
      const { missed, total } = echoRecall(level, 'interim');
      expect(1 - missed.length / total, `missed examples:\n${missed.slice(0, 12).join('\n')}`).toBeGreaterThanOrEqual(floor);
    });

    // The price: an answer that shares a content word with the question waits
    // for the verified transcript before it can interrupt. Measured 14.6%.
    it('delays at most 20% of genuine answers until the transcript is verified', () => {
      let heldBack = 0;
      let total = 0;
      for (const item of items) {
        for (const answer of item.answers) {
          total += 1;
          if (classifyPlaybackSpeech(answer, [item.question], 'interim') !== 'interrupt') heldBack += 1;
        }
      }
      expect(heldBack / total).toBeLessThanOrEqual(0.2);
    });

    it('still interrupts at once for speech that shares nothing with the assistant', () => {
      const swallowed: string[] = [];
      let total = 0;
      for (const item of items) {
        const spoken = item.question.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ');
        for (const phrase of GENUINE_INTERRUPTIONS) {
          if (spoken.includes(phrase.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').trim())) continue;
          total += 1;
          if (classifyPlaybackSpeech(phrase, [item.question], 'interim') !== 'interrupt') swallowed.push(`${item.id}: "${phrase}"`);
        }
      }
      // Measured 2 of 2735: a phrase that happens to reuse one of a question's content words.
      expect(swallowed.length / total, swallowed.join('\n')).toBeLessThanOrEqual(0.002);
    });
  });
});
