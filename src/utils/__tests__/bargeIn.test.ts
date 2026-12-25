import { describe, expect, it } from 'vitest';
import {
  PLAYBACK_ECHO_TAIL_MS,
  classifyPlaybackSpeech,
  getBargeInHoldDurationMs,
  hasEnoughBargeInSpeech,
  isExplicitBargeInCommand,
  isLikelyWhisperHallucination,
  isPlaybackEchoTranscript,
  isWithinPlaybackEchoTail,
  pushRecentSpokenText,
} from '../bargeIn';

describe('getBargeInHoldDurationMs', () => {
  it('requires less confirmation as interruption sensitivity increases', () => {
    expect(getBargeInHoldDurationMs('aggressive')).toBe(0);
    expect(getBargeInHoldDurationMs('balanced')).toBe(150);
    expect(getBargeInHoldDurationMs('relaxed')).toBe(400);
  });

  it('recognizes assistant words echoed back by the microphone', () => {
    expect(isPlaybackEchoTranscript(
      "Let's begin. How can people",
      "Let's begin. How can people become United States citizens?"
    )).toBe(true);
    expect(isPlaybackEchoTranscript(
      'Dwight Eisenhower was the 34th president',
      'Dwight Eisenhower was the 34th president of the United States.'
    )).toBe(true);
    expect(isPlaybackEchoTranscript(
      'How can people become United States citizen',
      "Let's begin. How can people become United States citizens?"
    )).toBe(true);
  });

  it('does not classify a genuine user interruption as assistant echo', () => {
    expect(isPlaybackEchoTranscript(
      'Wait, can you explain that?',
      'How can people become United States citizens?'
    )).toBe(false);
  });

  it('recognizes a near-echo with filler or misheard leading words', () => {
    expect(isPlaybackEchoTranscript(
      "But it's Memorial Day.",
      'What is Memorial Day?'
    )).toBe(true);
    expect(isPlaybackEchoTranscript(
      'the supreme law of the land',
      'What is the supreme law of the land?'
    )).toBe(true);
    expect(isPlaybackEchoTranscript(
      'What does the people mean?',
      'The U.S. Constitution starts with the words "We the People." What does "We the People" mean?'
    )).toBe(true);
  });

  it('does not treat a real answer that repeats part of the question as echo', () => {
    expect(isPlaybackEchoTranscript(
      'A holiday to honor soldiers who died in military service',
      'What is Memorial Day?'
    )).toBe(false);
    expect(isPlaybackEchoTranscript(
      'Citizens from their congressional district',
      'Who elects members of the House of Representatives?'
    )).toBe(false);
  });

  it('recognizes a duplicated echo transcript that is longer than the spoken response', () => {
    // The mic re-hears the full Polly response plus a repeat of its opening.
    expect(isPlaybackEchoTranscript(
      "Let's begin. How can people become United States citizens? Let's begin.",
      "Let's begin. How can people become United States citizens?"
    )).toBe(true);
  });

  it('normalizes Polly percent substitution in echoed transcripts', () => {
    expect(isPlaybackEchoTranscript(
      'The civics test has 50 percent of the questions on history',
      'The civics test has 50% of the questions on history.'
    )).toBe(true);
  });

  it('normalizes Polly ampersand substitution in echoed transcripts', () => {
    expect(isPlaybackEchoTranscript(
      'Smith and Jones signed the document',
      'Smith & Jones signed the document.'
    )).toBe(true);
  });

  it('waits for meaningful speech while allowing clear interruption commands', () => {
    expect(hasEnoughBargeInSpeech('how')).toBe(false);
    expect(hasEnoughBargeInSpeech('How can')).toBe(true);
    expect(hasEnoughBargeInSpeech('stop')).toBe(true);
  });
});

describe('echo that finishes transcribing after the next response began', () => {
  const previous = 'How can people become United States citizens?';
  const current = 'That is correct. Next, what is the supreme law of the land?';

  it('matches against any recent response, not only the current one', () => {
    expect(isPlaybackEchoTranscript('How can people become United States citizens', current)).toBe(false);
    expect(isPlaybackEchoTranscript('How can people become United States citizens', [current, previous])).toBe(true);
  });

  it('still lets a real answer through when several responses are remembered', () => {
    expect(isPlaybackEchoTranscript('the Constitution', [current, previous])).toBe(false);
  });
});

describe('echo whose words were reordered or swapped by the recognizer', () => {
  it('recognizes surviving content words of the response in the wrong order', () => {
    expect(isPlaybackEchoTranscript(
      'law supreme land',
      'What is the supreme law of the land?'
    )).toBe(true);
    expect(isPlaybackEchoTranscript(
      'uh Constitutian the writers wrote um',
      'Who wrote the Constitution?'
    )).toBe(true);
  });

  it('does not treat unrelated content words as echo', () => {
    expect(isPlaybackEchoTranscript(
      'law supreme land',
      'Who is the Commander in Chief of the military?'
    )).toBe(false);
  });
});

describe('requests the assistant never says', () => {
  it('lets a clarification request through even when it reuses the question words', () => {
    expect(isPlaybackEchoTranscript(
      'What does that mean',
      'The U.S. Constitution starts with the words "We the People." What does "We the People" mean?'
    )).toBe(false);
    expect(classifyPlaybackSpeech(
      'Can you say the question again',
      ['Who elects members of the House of Representatives?']
    )).toBe('interrupt');
  });

  it('does not let one misheard word turn the assistant\'s own question into a request', () => {
    // Field case (real speaker-to-mic loop): Whisper heard "We" as "Please".
    const question = 'The U.S. Constitution starts with the words "We the People." What does "We the People" mean?';
    expect(isPlaybackEchoTranscript('The US Constitution starts with the words "Please be the people."', question)).toBe(true);
    expect(isPlaybackEchoTranscript('Sorry the Constitution starts with the words we the people', question)).toBe(true);
    expect(classifyPlaybackSpeech('The US Constitution starts with the words "Please be the people."', [question])).toBe('echo');
  });

  it('still honors a short request made of intent words alone', () => {
    expect(classifyPlaybackSpeech('Please repeat', ['Who wrote the Constitution?'])).toBe('interrupt');
    expect(classifyPlaybackSpeech('Sorry, what?', ['Who wrote the Constitution?'])).toBe('interrupt');
  });

  it('is an echo when the assistant really did say it', () => {
    expect(isPlaybackEchoTranscript(
      'What does that mean',
      'The Nation\'s first motto was "E Pluribus Unum." What does that mean?'
    )).toBe(true);
  });
});

describe('isLikelyWhisperHallucination', () => {
  it.each([
    'Thank you.',
    'you',
    'Thanks for watching!',
    'Bye.',
    '[BLANK_AUDIO]',
    '(music)',
    '...',
    '   ',
  ])('flags the silence artefact %j', (transcript) => {
    expect(isLikelyWhisperHallucination(transcript)).toBe(true);
  });

  it.each([
    'The Constitution',
    'Thank you for explaining the Constitution',
    'I do not know',
  ])('keeps real speech %j', (transcript) => {
    expect(isLikelyWhisperHallucination(transcript)).toBe(false);
  });
});

describe('isExplicitBargeInCommand', () => {
  it.each(['stop', 'Stop.', 'Wait!', '  Hold on. ', 'Let me speak.'])('accepts punctuated command %j', (transcript) => {
    expect(isExplicitBargeInCommand(transcript)).toBe(true);
    expect(hasEnoughBargeInSpeech(transcript)).toBe(true);
  });

  it('does not treat a sentence containing the word as a command', () => {
    expect(isExplicitBargeInCommand('Do not stop the test')).toBe(false);
  });
});

describe('classifyPlaybackSpeech', () => {
  const spoken = ['What is the supreme law of the land?'];

  it.each([
    ['Stop.', 'command'],
    ['the supreme law of the land', 'echo'],
    ['Thank you.', 'noise'],
    ['uh the and', 'noise'],
    ['Wait, can you explain that?', 'interrupt'],
    ['I think it is the Constitution', 'interrupt'],
  ] as const)('%j -> %s', (transcript, verdict) => {
    expect(classifyPlaybackSpeech(transcript, spoken)).toBe(verdict);
  });
});

describe('isWithinPlaybackEchoTail', () => {
  it('treats speech shortly after playback ended as still playback-origin', () => {
    expect(isWithinPlaybackEchoTail(10_000 + PLAYBACK_ECHO_TAIL_MS, 10_000)).toBe(true);
    expect(isWithinPlaybackEchoTail(10_000 + PLAYBACK_ECHO_TAIL_MS + 1, 10_000)).toBe(false);
  });

  it('never applies before any playback has ended', () => {
    expect(isWithinPlaybackEchoTail(10_000, null)).toBe(false);
  });
});

describe('pushRecentSpokenText', () => {
  it('keeps the newest responses first, without repeats or blanks', () => {
    let recent: string[] = [];
    for (const text of ['one one', 'two two', '   ', 'one one', 'three three', 'four four']) {
      recent = pushRecentSpokenText(recent, text);
    }
    expect(recent).toEqual(['four four', 'three three', 'one one']);
  });
});

describe('unverified (interim) recognizer hypotheses', () => {
  const spoken = ["Let's begin. How can people become United States citizens?"];

  it('treats a garbled interim hypothesis that still shares a content word as echo', () => {
    // Early interim text is unstable: the recognizer revises it within a second.
    expect(classifyPlaybackSpeech("Lit's begin", spoken, 'interim')).toBe('echo');
    expect(classifyPlaybackSpeech('How can peeple', spoken, 'interim')).toBe('echo');
  });

  it('judges the same text by the stricter committed rule once it is final', () => {
    expect(classifyPlaybackSpeech("Lit's begin", spoken, 'committed')).toBe('interrupt');
    expect(classifyPlaybackSpeech("Lit's begin", spoken)).toBe('interrupt');
  });

  it('still interrupts at once for interim speech that shares nothing with the response', () => {
    expect(classifyPlaybackSpeech('Wait I already know this one', spoken, 'interim')).toBe('interrupt');
    expect(classifyPlaybackSpeech('Stop', spoken, 'interim')).toBe('command');
  });
});

describe('echo cancellation that the browser did not apply', () => {
  const spoken = ["Let's begin. How can people become United States citizens?"];

  it('judges verified text as leniently as an interim guess when echo cancellation is off', () => {
    expect(classifyPlaybackSpeech("Lit's begin", spoken, 'committed', true)).toBe('interrupt');
    expect(classifyPlaybackSpeech("Lit's begin", spoken, 'committed', false)).toBe('echo');
  });

  it('treats an unreported setting as unknown, not as disabled', () => {
    expect(classifyPlaybackSpeech("Lit's begin", spoken, 'committed', null)).toBe('interrupt');
  });

  it('never lets disabled echo cancellation swallow a command or unrelated speech', () => {
    expect(classifyPlaybackSpeech('Stop.', spoken, 'committed', false)).toBe('command');
    expect(classifyPlaybackSpeech('Wait I already know this one', spoken, 'committed', false)).toBe('interrupt');
  });
});
