import type { LearningGoalAnswers } from '../components/onboarding/optionConfig';
import type { UserSettings } from '../types/settings';

// F-17 PR-G2: the only mapping from onboarding answers to persisted settings.
// The client never decides a recommendation; it only saves the learner's
// answers and lets the server compute the plan from them.

export function testVersionFromAnswers(
  answers: LearningGoalAnswers,
): '2008' | '2020' | null {
  if (answers.filing === undefined) return null;
  return answers.filing === 'before_2025_10_20' ? '2008' : '2020';
}

export function learnerProfileUpdatesFromAnswers(
  answers: LearningGoalAnswers,
  options: { updatedAt: string; previousVersion: number | null },
): Partial<UserSettings> {
  const updates: Partial<UserSettings> = {};

  if (answers.goal !== undefined) updates.learning_motivation = answers.goal;
  if (answers.timing !== undefined) updates.interview_timeframe = answers.timing;
  if (answers.civics !== undefined) updates.self_rated_civics = answers.civics;
  if (answers.english !== undefined) updates.spoken_english_level = answers.english;
  if (answers.filing !== undefined) updates.n400_filing_window = answers.filing;
  if (answers.exception !== undefined) updates.age_residency_exception = answers.exception;

  const testVersion = testVersionFromAnswers(answers);
  if (testVersion !== null) updates.question_bank_test_version = testVersion;

  // An exemption note is advisory only. The learner must opt out of English
  // practice through the existing setting, so nothing is changed silently.
  updates.learning_profile_updated_at = options.updatedAt;
  updates.learning_profile_version = (options.previousVersion ?? 0) + 1;
  return updates;
}

/**
 * Inverse of learnerProfileUpdatesFromAnswers: the answers already saved for this learner,
 * so an interrupted onboarding resumes instead of starting over.
 */
export function answersFromSettings(settings: Partial<UserSettings>): LearningGoalAnswers {
  const answers: LearningGoalAnswers = {};
  if (settings.learning_motivation) answers.goal = settings.learning_motivation;
  if (settings.interview_timeframe) answers.timing = settings.interview_timeframe;
  if (settings.self_rated_civics) answers.civics = settings.self_rated_civics;
  if (settings.spoken_english_level) answers.english = settings.spoken_english_level;
  if (settings.n400_filing_window) answers.filing = settings.n400_filing_window;
  if (settings.age_residency_exception) answers.exception = settings.age_residency_exception;
  return answers;
}
