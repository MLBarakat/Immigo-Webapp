// F-17 PR-G2: profile answers persisted by the onboarding wizard.
import { describe, expect, it } from 'vitest';

import type { LearningGoalAnswers } from '../../components/onboarding/optionConfig';
import {
  answersFromSettings,
  learnerProfileUpdatesFromAnswers,
  testVersionFromAnswers,
} from '../onboardingProfile';

describe('onboarding profile persistence mapping (PR-G2)', () => {
  const updatedAt = '2026-11-30T00:00:00.000Z';

  it('maps required and optional answers with a version bump', () => {
    const answers: LearningGoalAnswers = {
      goal: 'learn_civics',
      timing: 'one_to_three_months',
      civics: 'some',
      english: 'slow_simple',
      filing: 'on_or_after_2025_10_20',
      exception: 'special_65_20',
    };

    expect(learnerProfileUpdatesFromAnswers(answers, { updatedAt, previousVersion: 3 })).toEqual({
      learning_motivation: 'learn_civics',
      interview_timeframe: 'one_to_three_months',
      self_rated_civics: 'some',
      spoken_english_level: 'slow_simple',
      n400_filing_window: 'on_or_after_2025_10_20',
      age_residency_exception: 'special_65_20',
      question_bank_test_version: '2020',
      learning_profile_updated_at: updatedAt,
      learning_profile_version: 4,
    });
  });

  it('selects the 2008 bank only for the pre-2025 filing window', () => {
    expect(testVersionFromAnswers({ filing: 'before_2025_10_20' })).toBe('2008');
    expect(testVersionFromAnswers({ filing: 'not_filed' })).toBe('2020');
    expect(testVersionFromAnswers({ filing: 'unsure' })).toBe('2020');
    expect(testVersionFromAnswers({})).toBeNull();
  });

  it('does not silently change the English practice setting for an exemption', () => {
    const updates = learnerProfileUpdatesFromAnswers(
      { exception: 'exception_50_20' },
      { updatedAt, previousVersion: null },
    );

    expect(updates).not.toHaveProperty('include_english_simulation');
    expect(updates.learning_profile_version).toBe(1);
  });
});

describe('answersFromSettings', () => {
  it('returns nothing for a learner with no saved profile', () => {
    expect(answersFromSettings({})).toEqual({});
    expect(answersFromSettings({ learning_motivation: null, spoken_english_level: null })).toEqual({});
  });

  it('is the inverse of the persistence mapping, so an interrupted onboarding resumes', () => {
    const answers: LearningGoalAnswers = {
      goal: 'pass_interview',
      timing: 'one_to_three_months',
      civics: 'some',
      english: 'conversational',
      filing: 'on_or_after_2025_10_20',
      exception: 'none',
    };
    const updates = learnerProfileUpdatesFromAnswers(answers, {
      updatedAt: '2026-11-30T00:00:00.000Z',
      previousVersion: null,
    });
    expect(answersFromSettings(updates)).toEqual(answers);
  });
});
