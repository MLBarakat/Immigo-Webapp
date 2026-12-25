import type { BargeIn } from '../types/settings';

export function getBargeInHoldDurationMs(style: BargeIn): number {
  switch (style) {
    case 'aggressive':
      return 0;
    case 'balanced':
      return 150;
    case 'relaxed':
      return 400;
  }
}

/** Polly text-normalisation substitutions spoken aloud but written as symbols. */
const POLLY_SUBSTITUTIONS: Record<string, string> = {
  '%': 'percent',
  '&': 'and',
  '@': 'at',
  '$': 'dollar',
  '#': 'number',
};

const CONTRACTION_EXPANSIONS: Record<string, string> = {
  "it's": 'it is',
  "that's": 'that is',
  "what's": 'what is',
  "who's": 'who is',
  "there's": 'there is',
  "here's": 'here is',
  "let's": 'let us',
  "don't": 'do not',
  "doesn't": 'does not',
  "didn't": 'did not',
  "can't": 'can not',
  "won't": 'will not',
  "isn't": 'is not',
  "aren't": 'are not',
  "wasn't": 'was not',
  "weren't": 'were not',
  "i'm": 'i am',
  "you're": 'you are',
  "we're": 'we are',
  "they're": 'they are',
  "i've": 'i have',
  "you've": 'you have',
  "we've": 'we have',
  "they've": 'they have',
  "i'll": 'i will',
  "you'll": 'you will',
  "we'll": 'we will',
  "they'll": 'they will',
  "i'd": 'i would',
  "you'd": 'you would',
  "we'd": 'we would',
  "they'd": 'they would',
};

function normalizeSpeech(text: string): string[] {
  let normalized = text.toLocaleLowerCase();
  // Polly renders symbols as spoken words (e.g. "50%" → "50 percent"). Expand
  // them so an echoed transcript can match the spoken response word-for-word.
  for (const [symbol, word] of Object.entries(POLLY_SUBSTITUTIONS)) {
    normalized = normalized.replace(new RegExp(`\\${symbol}`, 'g'), ` ${word} `);
  }
  const tokens = normalized.match(/[\p{L}\p{N}']+/gu) ?? [];
  return tokens.flatMap((token) => (CONTRACTION_EXPANSIONS[token] ?? token).split(' '));
}

function isSameRecognizedWord(heard: string, spoken: string): boolean {
  if (heard === spoken) return true;
  if (heard.length < 4 || spoken.length < 4 || Math.abs(heard.length - spoken.length) > 1) return false;

  let edits = 0;
  let heardIndex = 0;
  let spokenIndex = 0;
  while (heardIndex < heard.length && spokenIndex < spoken.length) {
    if (heard[heardIndex] === spoken[spokenIndex]) {
      heardIndex += 1;
      spokenIndex += 1;
      continue;
    }
    edits += 1;
    if (edits > 1) return false;
    if (heard.length > spoken.length) heardIndex += 1;
    else if (spoken.length > heard.length) spokenIndex += 1;
    else {
      heardIndex += 1;
      spokenIndex += 1;
    }
  }
  return true;
}

/** Length of the longest ordered word match between two transcripts. */
function orderedMatchLength(a: string[], b: string[]): number {
  const previous = new Array<number>(b.length + 1).fill(0);
  for (const wordA of a) {
    let diagonal = 0;
    for (let j = 1; j <= b.length; j += 1) {
      const above = previous[j];
      if (isSameRecognizedWord(wordA, b[j - 1])) {
        previous[j] = diagonal + 1;
      } else if (previous[j - 1] > previous[j]) {
        previous[j] = previous[j - 1];
      }
      diagonal = above;
    }
  }
  return previous[b.length];
}

export function isPlaybackEchoTranscript(transcript: string, spokenResponse: string): boolean {
  const heardWords = normalizeSpeech(transcript);
  const spokenWords = normalizeSpeech(spokenResponse);
  if (heardWords.length === 0 || spokenWords.length === 0) return false;

  // An echo may arrive with extra or misheard words around the narration
  // (Whisper hears "But it's Memorial Day." for "What is Memorial Day?"), or
  // as a duplicated response longer than the spoken text. Treat it as echo
  // when most of the shorter transcript appears in order in the other one.
  const shorterWordCount = Math.min(heardWords.length, spokenWords.length);
  const matchedWords = orderedMatchLength(heardWords, spokenWords);
  const requiredMatches = Math.min(2, shorterWordCount);
  return matchedWords >= requiredMatches && matchedWords / shorterWordCount >= 0.6;
}

export function hasEnoughBargeInSpeech(transcript: string): boolean {
  const words = normalizeSpeech(transcript);
  return words.length >= 2 || isExplicitBargeInCommand(transcript);
}

export function isExplicitBargeInCommand(transcript: string): boolean {
  return /^(stop|wait|pause|hold on|let me speak|let me talk)$/i.test(transcript.trim());
}
