import fs from 'node:fs';
import path from 'node:path';

/**
 * Deterministic model of what an ASR hears when the assistant's own voice
 * bleeds back into the microphone: dropped words, near-miss spellings, wrong
 * suffixes, substituted words, filler, and a clipped window of the sentence.
 * Seeded, so a failure is reproducible.
 */
export interface EchoDegradation {
  /** Probability of dropping a word. */
  drop: number;
  /** Probability of a one-character error in a word of 4+ letters. */
  mutate: number;
  /** Probability of a wrong suffix (plural / tense) on a word of 4+ letters. */
  suffix: number;
  /** Probability of replacing a word with an unrelated vocabulary word. */
  substitute: number;
  /** Probability of inserting a filler word before a word. */
  filler: number;
  /** Smallest fraction of the sentence the ASR caught (it hears a window). */
  minWindow: number;
}

export const ECHO_DEGRADATION_LEVELS = {
  light: { drop: 0.05, mutate: 0.1, suffix: 0.1, substitute: 0, filler: 0.05, minWindow: 0.8 },
  moderate: { drop: 0.15, mutate: 0.2, suffix: 0.15, substitute: 0.08, filler: 0.1, minWindow: 0.6 },
  heavy: { drop: 0.25, mutate: 0.3, suffix: 0.2, substitute: 0.15, filler: 0.15, minWindow: 0.5 },
} as const satisfies Record<string, EchoDegradation>;

export type EchoDegradationLevel = keyof typeof ECHO_DEGRADATION_LEVELS;

const FILLERS = ['uh', 'but', 'and', 'so', 'um', 'okay', 'well'];
const SUFFIX_SWAPS: ReadonlyArray<readonly [RegExp, string]> = [
  [/s$/, ''],
  [/ed$/, 's'],
  [/ing$/, 's'],
  [/$/, 's'],
  [/y$/, 'ies'],
];

export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function degradeEchoTranscript(
  spoken: string,
  level: EchoDegradation,
  random: () => number,
  vocabulary: readonly string[],
): string {
  const words = spoken.split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';

  const windowSize = Math.max(
    Math.min(2, words.length),
    Math.round(words.length * (level.minWindow + random() * (1 - level.minWindow))),
  );
  const start = Math.floor(random() * (words.length - windowSize + 1));
  const heard: string[] = [];

  for (const original of words.slice(start, start + windowSize)) {
    if (random() < level.filler) heard.push(FILLERS[Math.floor(random() * FILLERS.length)]);
    if (random() < level.drop) continue;
    let word = original;
    if (random() < level.substitute && vocabulary.length > 0) {
      word = vocabulary[Math.floor(random() * vocabulary.length)];
    } else {
      const letters = word.replace(/[^\p{L}]/gu, '');
      if (letters.length >= 4 && random() < level.mutate) {
        const index = 1 + Math.floor(random() * (word.length - 1));
        word = `${word.slice(0, index)}${random() < 0.5 ? 'e' : 'a'}${word.slice(index + 1)}`;
      } else if (letters.length >= 4 && random() < level.suffix) {
        const [pattern, replacement] = SUFFIX_SWAPS[Math.floor(random() * SUFFIX_SWAPS.length)];
        word = word.replace(pattern, replacement);
      }
    }
    heard.push(word);
  }
  return heard.join(' ');
}

interface BankItem {
  id: string;
  question: string;
  acceptableAnswers?: string[];
}

export interface CivicsBankItem {
  edition: string;
  id: string;
  question: string;
  answers: string[];
}

/** Every tracked civics question and its accepted learner answers (both editions). */
export function loadCivicsBankItems(): CivicsBankItem[] {
  const directory = path.resolve(process.cwd(), 'amplify', 'functions', 'transcript');
  return ['2008-100', '2020-128'].flatMap((edition) => {
    const bank = JSON.parse(
      fs.readFileSync(path.join(directory, `civics-bank.${edition}.json`), 'utf8'),
    ) as { items: BankItem[] };
    return bank.items.map((item) => ({
      edition,
      id: item.id,
      question: item.question,
      answers: (item.acceptableAnswers ?? []).map((answer) => answer.replace(/\([^)]*\)/g, ' ').trim()).filter(Boolean),
    }));
  });
}

/** Phrases a learner really says over the assistant. None is an echo of any question. */
export const GENUINE_INTERRUPTIONS: readonly string[] = [
  'Wait, can you repeat that?',
  'Can you say that again',
  'I do not know',
  'Skip this question',
  'What does that mean',
  'Can you explain that please',
  'Slow down a little',
  'I need a hint',
  'Let me answer now',
  'Next question please',
  'I want to stop for today',
  'Could you spell that for me',
];
