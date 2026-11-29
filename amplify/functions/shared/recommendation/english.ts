// F-17 PLAN-REC-01 PR-07: English requirement and section status.

import {
  ENGLISH_ON_TRACK_RATE,
  ENGLISH_READY_RATE,
  ENGLISH_READY_RECENT,
  ENGLISH_WINDOW,
  VOICE_FRICTION_MIN,
  VOICE_FRICTION_RATE,
  VOICE_FRICTION_WINDOW,
} from './params';
import { toMillis } from './time';
import type {
  EnglishAnswer,
  EnglishResult,
  EnglishStatus,
  ExamFormat,
  LearnerSnapshot,
  SpokenEnglishLevel,
} from './types';

const EXEMPTIONS = new Set(['exception_50_20', 'exception_55_15', 'special_65_20']);

function sectionStatus(answers: readonly EnglishAnswer[]): EnglishStatus {
  const recent = [...answers]
    .sort((left, right) => toMillis(left.createdAt) - toMillis(right.createdAt))
    .slice(-ENGLISH_WINDOW);
  if (recent.length === 0) return 'not_assessed';
  const passed = recent.filter((answer) => answer.verdict === 'correct').length;
  const passRate = passed / recent.length;
  const last = recent.slice(-ENGLISH_READY_RECENT);
  if (last.length === ENGLISH_READY_RECENT
    && last.every((answer) => answer.verdict === 'correct')
    && passRate >= ENGLISH_READY_RATE) {
    return 'ready';
  }
  return passRate >= ENGLISH_ON_TRACK_RATE ? 'on_track' : 'needs_work';
}

function speakingBase(level: SpokenEnglishLevel | null): EnglishStatus {
  switch (level) {
    case 'just_starting':
    case 'slow_simple':
      return 'needs_work';
    case 'conversational':
      return 'on_track';
    case 'fluent':
      return 'ready';
    default:
      return 'not_assessed';
  }
}

function raise(status: EnglishStatus): EnglishStatus {
  if (status === 'needs_work') return 'on_track';
  if (status === 'on_track') return 'ready';
  return status;
}

function voiceFrictionRaises(snapshot: LearnerSnapshot): boolean {
  const voice = snapshot.gradedAnswers
    .filter((answer) => answer.inputMethod === 'voice')
    .sort((left, right) => toMillis(left.createdAt) - toMillis(right.createdAt))
    .slice(-VOICE_FRICTION_WINDOW);
  if (voice.length < VOICE_FRICTION_MIN) return false;
  const reasked = voice.filter((answer) => answer.reasked === true).length;
  return reasked / voice.length < VOICE_FRICTION_RATE;
}

export function computeEnglish(snapshot: LearnerSnapshot, format: ExamFormat): EnglishResult {
  const exception = snapshot.profile.ageResidencyException;
  const exempt = exception !== null && EXEMPTIONS.has(exception);
  const required = !exempt && format.englishRequired;

  if (!required) {
    return {
      required: false,
      exemptReason: exempt ? exception : null,
      reading: 'exempt',
      writing: 'exempt',
      speaking: 'exempt',
    };
  }

  const readingAnswers = snapshot.englishAnswers.filter((answer) => answer.section === 'reading');
  const writingAnswers = snapshot.englishAnswers.filter((answer) => answer.section === 'writing');
  const speaking = voiceFrictionRaises(snapshot)
    ? raise(speakingBase(snapshot.profile.spokenEnglishLevel))
    : speakingBase(snapshot.profile.spokenEnglishLevel);

  return {
    required: true,
    exemptReason: null,
    reading: sectionStatus(readingAnswers),
    writing: sectionStatus(writingAnswers),
    speaking,
  };
}

/** The plan recommends turning English simulation off only when English is exempt. */
export function shouldRecommendEnglishOff(english: EnglishResult): boolean {
  return english.required === false;
}
