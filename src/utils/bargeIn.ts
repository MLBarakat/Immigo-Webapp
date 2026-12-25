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

/**
 * Speech that begins this soon after assistant audio ends is still treated as
 * playback-origin. Output devices report `ended` before the sound has left the
 * speaker (Bluetooth sinks add 150-300 ms) and rooms ring after it stops, so
 * the tail of the assistant's own voice reaches the mic after playback ended.
 */
export const PLAYBACK_ECHO_TAIL_MS = 800;

export function isWithinPlaybackEchoTail(nowMs: number, playbackEndedAtMs: number | null): boolean {
  return playbackEndedAtMs !== null && nowMs - playbackEndedAtMs <= PLAYBACK_ECHO_TAIL_MS;
}

/**
 * A suspected interruption pauses the assistant instead of cutting it, then
 * confirms or resumes (the false-interruption recovery voice-agent platforms use).
 *
 * Pausing stops the echo source. Audio already in flight still drains through
 * the recognizer for a moment, so updates inside the settle window prove
 * nothing; speech that carries on after it is the learner, because the
 * assistant's own voice is silent by then.
 */
export const PAUSE_SETTLE_MS = 400;
/** No further speech heard this long after the pause: it was a false alarm. */
export const SUSPENDED_RESUME_AFTER_MS = 2000;
/** A pause never outlasts this, even if recognition seems stuck. */
export const MAX_SUSPENDED_MS = 6000;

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

function withoutFillers(words: string[]): string[] {
  return words.filter((word) => !FILLERS.has(word));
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

/** Disfluencies an ASR inserts or keeps; they carry no evidence either way. */
const FILLERS: ReadonlySet<string> = new Set(['uh', 'um', 'er', 'erm', 'ah', 'hmm', 'mm', 'mhm', 'huh']);

/**
 * Function words. Two sentences share them by chance, so they are not evidence
 * of echo and are not, by themselves, something a learner meant to say.
 */
const STOPWORDS: ReadonlySet<string> = new Set([
  'a', 'an', 'the', 'of', 'to', 'in', 'on', 'at', 'by', 'for', 'from', 'with', 'as', 'into', 'than',
  'and', 'or', 'but', 'so', 'if', 'is', 'are', 'was', 'were', 'be', 'been', 'am', 'it', 'its', 'this',
  'that', 'these', 'those', 'do', 'does', 'did', 'can', 'could', 'will', 'would', 'should', 'have',
  'has', 'had', 'we', 'you', 'i', 'he', 'she', 'they', 'us', 'me', 'my', 'your', 'our', 'their', 'his',
  'her', 'what', 'who', 'which', 'how', 'when', 'where', 'why', 'there', 'here', 'okay', 'well', 'now',
]);

function contentWords(words: string[]): string[] {
  return words.filter((word) => !STOPWORDS.has(word) && !FILLERS.has(word));
}

function isOrderedEcho(heardWords: string[], spokenWords: string[]): boolean {
  // An echo may arrive with extra or misheard words around the narration
  // (Whisper hears "But it's Memorial Day." for "What is Memorial Day?"), or
  // as a duplicated response longer than the spoken text. Treat it as echo
  // when most of the shorter transcript appears in order in the other one.
  const shorterWordCount = Math.min(heardWords.length, spokenWords.length);
  const matchedWords = orderedMatchLength(heardWords, spokenWords);
  const requiredMatches = Math.min(2, shorterWordCount);
  return matchedWords >= requiredMatches && matchedWords / shorterWordCount >= 0.6;
}

/**
 * Speaker bleed garbles word order and swaps words, which defeats an ordered
 * match, yet the content words that survive still come from the response. More
 * than half of the heard content words appearing in it is echo. 0.6 is the
 * knee measured against the civics bank (tests/unit/barge_in_echo_corpus):
 * 0.5 suppresses four times as much genuine learner speech.
 */
const MIN_CONTENT_OVERLAP = 0.6;

/**
 * How much of a transcript can be trusted. `interim` is a live recognizer
 * guess that is revised within a second; `committed` is the verified result.
 */
export type SpeechEvidence = 'interim' | 'committed';

function isContentOverlapEcho(heardWords: string[], spokenWords: string[], evidence: SpeechEvidence): boolean {
  const heardContent = contentWords(heardWords);
  if (heardContent.length === 0) return false;
  const spokenContent = contentWords(spokenWords);
  const shared = heardContent.filter((word) => spokenContent.some((spoken) => isSameRecognizedWord(word, spoken)));
  if (shared.length === 0) return false;
  // An interim guess is the weakest evidence there is, and the barge-in hold
  // is shorter than a recognizer takes to correct it: one surviving content
  // word of the response is enough to wait for the verified text.
  return evidence === 'interim' || shared.length / heardContent.length >= MIN_CONTENT_OVERLAP;
}

/**
 * Phrases that open a spoken request to the assistant. The assistant's
 * questions do not contain them, so a transcript that STARTS with one the
 * assistant did not just say is the learner speaking, even when the rest reuses
 * its words ("What does that mean?" after "...What does 'We the People' mean?").
 *
 * The phrase must open the transcript: a recognizer swaps single words for
 * look-alikes anywhere inside echo ("We the People" heard as "Please be the
 * people"), and one such word must never turn the assistant's own voice into a
 * learner request. Single-word openers count only in a very short utterance.
 */
const MULTI_WORD_REQUEST_OPENERS: readonly string[] = [
  'can you', 'could you', 'would you', 'i do not', 'i need', 'i want', 'let me', 'never mind',
  'excuse me', 'say that again', 'what does that', 'what do you mean',
];
const SINGLE_WORD_REQUEST_OPENERS: readonly string[] = ['please', 'sorry', 'pardon', 'repeat'];
const MAX_WORDS_FOR_SINGLE_WORD_OPENER = 3;

function carriesInterruptionIntent(heardWords: string[], spokenWords: string[]): boolean {
  const heard = asPhraseText(heardWords);
  const spoken = asPhraseText(spokenWords);
  const openers = heardWords.length <= MAX_WORDS_FOR_SINGLE_WORD_OPENER
    ? [...MULTI_WORD_REQUEST_OPENERS, ...SINGLE_WORD_REQUEST_OPENERS]
    : MULTI_WORD_REQUEST_OPENERS;
  return openers.some((phrase) => heard.startsWith(` ${phrase} `) && !spoken.includes(` ${phrase} `));
}

function asPhraseText(words: string[]): string {
  return ` ${words.join(' ')} `;
}

/**
 * True when `transcript` is the assistant's own speech heard back through the
 * microphone. `spoken` may list several recent responses (newest first): an
 * echo transcript is often finished only after the next response has begun.
 */
export function isPlaybackEchoTranscript(
  transcript: string,
  spoken: string | readonly string[],
  evidence: SpeechEvidence = 'committed',
): boolean {
  const heardWords = withoutFillers(normalizeSpeech(transcript));
  if (heardWords.length === 0) return false;

  return (typeof spoken === 'string' ? [spoken] : spoken).some((text) => {
    const spokenWords = withoutFillers(normalizeSpeech(text));
    if (spokenWords.length === 0) return false;
    if (carriesInterruptionIntent(heardWords, spokenWords)) return false;
    return isOrderedEcho(heardWords, spokenWords) || isContentOverlapEcho(heardWords, spokenWords, evidence);
  });
}

/**
 * Phrases Whisper emits for silence and noise (training-data artefacts). They
 * are never a learner's intent, and room noise during playback produces them.
 */
const WHISPER_HALLUCINATIONS: ReadonlySet<string> = new Set([
  'you', 'thank you', 'thanks', 'thank you very much', 'thank you so much', 'thanks for watching',
  'thank you for watching', 'thank you for watching and i will see you in the next video',
  'bye', 'bye bye', 'goodbye', 'see you next time', 'see you in the next video',
  'subscribe', 'please subscribe', 'like and subscribe', 'i m sorry', 'so', 'okay', 'oh',
]);

export function isLikelyWhisperHallucination(transcript: string): boolean {
  const trimmed = transcript.trim();
  // Bracketed sound annotations and bare punctuation: "[BLANK_AUDIO]", "(music)", "...".
  if (/^[[(*♪]/.test(trimmed) && /[\])*♪]$/.test(trimmed)) return true;
  const words = trimmed.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  if (words.length === 0) return true;
  return WHISPER_HALLUCINATIONS.has(words.join(' '));
}

export function hasEnoughBargeInSpeech(transcript: string): boolean {
  const words = normalizeSpeech(transcript);
  return words.length >= 2 || isExplicitBargeInCommand(transcript);
}

export function isExplicitBargeInCommand(transcript: string): boolean {
  // Whisper punctuates ("Stop." / "Wait!"); the command is the words.
  const words = (transcript.toLocaleLowerCase().match(/\p{L}+/gu) ?? []).join(' ');
  return /^(stop|wait|pause|hold on|let me speak|let me talk)$/.test(words);
}

/** How many past responses stay eligible as the source of an echo transcript. */
const RECENT_SPOKEN_TEXT_LIMIT = 3;

/** Newest-first list of what the assistant recently said aloud (no blanks, no repeats). */
export function pushRecentSpokenText(recent: readonly string[], text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [...recent];
  return [trimmed, ...recent.filter((entry) => entry !== trimmed)].slice(0, RECENT_SPOKEN_TEXT_LIMIT);
}

export type PlaybackSpeechVerdict =
  /** An explicit stop-style command: always interrupts. */
  | 'command'
  /** The assistant's own voice heard back: never interrupts, never a user turn. */
  | 'echo'
  /** Silence/noise artefacts or function words only: no learner intent. */
  | 'noise'
  /** Speech that is not the assistant's: a genuine interruption. */
  | 'interrupt';

/**
 * The single decision for speech that overlaps assistant playback. Both the
 * live barge-in path and the committed-transcript path use it so they cannot
 * disagree about what counts as the learner.
 */
export function classifyPlaybackSpeech(
  transcript: string,
  recentSpokenTexts: readonly string[],
  evidence: SpeechEvidence = 'committed',
  echoCancellation: boolean | null = null,
): PlaybackSpeechVerdict {
  // Without echo cancellation the mic hears the full-strength speaker, so even
  // verified text may be garbled bleed: judge it as leniently as an interim guess.
  const effectiveEvidence: SpeechEvidence = echoCancellation === false ? 'interim' : evidence;
  if (isExplicitBargeInCommand(transcript)) return 'command';
  if (isLikelyWhisperHallucination(transcript)) return 'noise';
  if (contentWords(withoutFillers(normalizeSpeech(transcript))).length === 0) return 'noise';
  if (isPlaybackEchoTranscript(transcript, recentSpokenTexts, effectiveEvidence)) return 'echo';
  return 'interrupt';
}
