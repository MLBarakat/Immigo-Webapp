// amplify/functions/transcript/turn/server-copy.ts
// Typed server copy catalog (F5).
//
// All system/coach voice copy used by the transcript Lambda lives in the
// app locale files (src/i18n/locales/{locale}/conversation.json) under the
// top-level "server" namespace. Those files are the single source of truth
// for every locale; this module only provides typed, locale-aware access.
//
// Exam content (USCIS officer questions, answers, English tasks) stays in
// English; only safety/help/silence/completion and coach voice copy is
// localized.
//
// `safeReplyKey` on `TurnOutcome` references one of these keys, so the
// handler can resolve the localized string at runtime instead of carrying
// inline per-locale objects.

import type { OnboardingLanguage } from './mode-onboarding';
import enUS from '../../../../src/i18n/locales/en-US/conversation.json';
import esES from '../../../../src/i18n/locales/es-ES/conversation.json';
import frFR from '../../../../src/i18n/locales/fr-FR/conversation.json';
import arSA from '../../../../src/i18n/locales/ar-SA/conversation.json';

export type ServerCopyKey = keyof (typeof enUS)['server'];
export type ServerCopyEntry = Readonly<Record<OnboardingLanguage, string>>;

const CATALOGS: Readonly<Record<OnboardingLanguage, Readonly<Record<ServerCopyKey, string>>>> = {
  'en-US': enUS.server,
  'es-ES': esES.server,
  'fr-FR': frFR.server,
  'ar-SA': arSA.server,
};

function entry(key: ServerCopyKey): ServerCopyEntry {
  return {
    'en-US': CATALOGS['en-US'][key],
    'es-ES': CATALOGS['es-ES'][key],
    'fr-FR': CATALOGS['fr-FR'][key],
    'ar-SA': CATALOGS['ar-SA'][key],
  };
}

export const SERVER_COPY: Readonly<Record<ServerCopyKey, ServerCopyEntry>> = {
  legalAdvice: entry('legalAdvice'),
  manipulation: entry('manipulation'),
  clarify: entry('clarify'),
  safeFail: entry('safeFail'),
  offTopic: entry('offTopic'),
  confirm: entry('confirm'),
  practiceRetry: entry('practiceRetry'),
  dynamicAnswer: entry('dynamicAnswer'),
  parseFailure: entry('parseFailure'),
  answerWithoutGrade: entry('answerWithoutGrade'),
  answerWithoutActiveQuestion: entry('answerWithoutActiveQuestion'),
  unclearInput: entry('unclearInput'),
  dynamicUngraded: entry('dynamicUngraded'),
  standardHintRefused: entry('standardHintRefused'),
  standardAnswerAck: entry('standardAnswerAck'),
  awaitingConfirmation: entry('awaitingConfirmation'),
  nearMiss: entry('nearMiss'),
  practiceNearMissRetry: entry('practiceNearMissRetry'),
  feedbackCorrect: entry('feedbackCorrect'),
  feedbackIncorrect: entry('feedbackIncorrect'),
  feedbackPartial: entry('feedbackPartial'),
  feedbackDynamic: entry('feedbackDynamic'),
  studyFeedbackIncorrect: entry('studyFeedbackIncorrect'),
  standardNextQuestion: entry('standardNextQuestion'),
  questionNumberLabel: entry('questionNumberLabel'),
  practiceNextOne: entry('practiceNextOne'),
  practiceNextHere: entry('practiceNextHere'),
  practiceFirstQuestion: entry('practiceFirstQuestion'),
  unclearReturnToQuestion: entry('unclearReturnToQuestion'),
  silenceReturnToQuestion: entry('silenceReturnToQuestion'),
  keepGoing: entry('keepGoing'),
  verdictStandardCorrect: entry('verdictStandardCorrect'),
  verdictStandardIncorrect: entry('verdictStandardIncorrect'),
  verdictStandardPartial: entry('verdictStandardPartial'),
  verdictPracticeCorrect: entry('verdictPracticeCorrect'),
  verdictPracticeIncorrect: entry('verdictPracticeIncorrect'),
  verdictPracticePartial: entry('verdictPracticePartial'),
  verdictStudyCorrect: entry('verdictStudyCorrect'),
  verdictStudyIncorrect: entry('verdictStudyIncorrect'),
  verdictStudyPartial: entry('verdictStudyPartial'),
  completionAnnouncement: entry('completionAnnouncement'),
  completionScoreLinePassed: entry('completionScoreLinePassed'),
  completionScoreLineMissed: entry('completionScoreLineMissed'),
  englishCompletionFallback: entry('englishCompletionFallback'),
  englishReadingTransition: entry('englishReadingTransition'),
  englishWritingTransition: entry('englishWritingTransition'),
  englishSectionSkipped: entry('englishSectionSkipped'),
  openingAcknowledgement: entry('openingAcknowledgement'),
  modePracticeLabel: entry('modePracticeLabel'),
  modeStudyLabel: entry('modeStudyLabel'),
  modeFirstTimePractice: entry('modeFirstTimePractice'),
  modeFirstTimeStudy: entry('modeFirstTimeStudy'),
  modeReadyPractice: entry('modeReadyPractice'),
  modeReadyStudy: entry('modeReadyStudy'),
  allFocusAreasLabel: entry('allFocusAreasLabel'),
  modeReturningPractice: entry('modeReturningPractice'),
  modeReturningStudy: entry('modeReturningStudy'),
  modeReturningAllFocus: entry('modeReturningAllFocus'),
  modeReturningFocus: entry('modeReturningFocus'),
  modeSavedAllFocus: entry('modeSavedAllFocus'),
  modeSavedFocus: entry('modeSavedFocus'),
  modeReadyGateSuffix: entry('modeReadyGateSuffix'),
  modeKeepAllFocus: entry('modeKeepAllFocus'),
  modeKeepFocus: entry('modeKeepFocus'),
  modeFocusConfirmation: entry('modeFocusConfirmation'),
  modeCycleNotice: entry('modeCycleNotice'),
  standardModeSwitch: entry('standardModeSwitch'),
  studyQuestionNumber: entry('studyQuestionNumber'),
  studyQuestionLeadIn: entry('studyQuestionLeadIn'),
  studyAnswersLeadIn: entry('studyAnswersLeadIn'),
  studyDynamicAnswer: entry('studyDynamicAnswer'),
  studyAnswerInvitation: entry('studyAnswerInvitation'),
  studyFeedbackAnswersLeadIn: entry('studyFeedbackAnswersLeadIn'),
  studyFeedbackDynamic: entry('studyFeedbackDynamic'),
  examIntroFirstFacts: entry('examIntroFirstFacts'),
  examIntroTestVersion: entry('examIntroTestVersion'),
  examIntroInput: entry('examIntroInput'),
  examIntroNoHints: entry('examIntroNoHints'),
  examIntroTopics: entry('examIntroTopics'),
  examIntroEnglish: entry('examIntroEnglish'),
  examIntroGreetingMorning: entry('examIntroGreetingMorning'),
  examIntroGreetingAfternoon: entry('examIntroGreetingAfternoon'),
  examIntroGreetingEvening: entry('examIntroGreetingEvening'),
  examIntroGreetingNeutral: entry('examIntroGreetingNeutral'),
  examIntroOfficer: entry('examIntroOfficer'),
  examIntroResumeOfficer: entry('examIntroResumeOfficer'),
  examIntroReady: entry('examIntroReady'),
  examIntroReturning: entry('examIntroReturning'),
  examIntroReturningPassed: entry('examIntroReturningPassed'),
  examIntroReturningMissed: entry('examIntroReturningMissed'),
  examIntroReturningEndedEarly: entry('examIntroReturningEndedEarly'),
  examIntroReturningFullSet: entry('examIntroReturningFullSet'),
  examIntroResume: entry('examIntroResume'),
};

/** Resolve a localized server copy string by key and language. */
export function serverCopy(key: ServerCopyKey, language: OnboardingLanguage): string {
  return CATALOGS[language][key];
}

/** Resolve a localized server copy string and fill `{name}` placeholders. */
export function serverCopyTemplate(
  key: ServerCopyKey,
  language: OnboardingLanguage,
  values: Readonly<Record<string, string | number>>,
): string {
  return Object.entries(values).reduce(
    (text, [name, value]) => text.split(`{${name}}`).join(String(value)),
    serverCopy(key, language),
  );
}
