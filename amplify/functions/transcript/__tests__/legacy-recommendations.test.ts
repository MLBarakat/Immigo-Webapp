// @vitest-environment node
// PLAN-REC-01 PR-02 characterization. Pins the legacy recommendation behavior
// listed as L-01...L-21 before any of it moves into the F-17 engine. These
// tests call production functions only; they do not reimplement their logic.
import { describe, expect, it } from 'vitest';
import { allItems, getFirstQuestion, getNextSequentialQuestion, getStudyCategories, selectNextQuestion } from '../turn/bank';
import { selectFocusedPracticeQuestion, selectFocusedStudyQuestion } from '../turn/focus';
import {
  MAX_EXAM_QUESTIONS,
  questionBucket,
  summarizePreviousExam,
  type MockExamMasterySnapshot,
} from '../turn/mock-exam-selector';
import { recommendLearningMode, recommendationReason } from '../turn/mode-onboarding';
import {
  buildCompletionSummaryPrompt,
  buildGreetingPrompt,
  buildModeTransitionPrompt,
  buildProgressQueryPrompt,
  buildWelcomeBannerPrompt,
} from '../turn/turn-interpreter';
import type { CivicsItem, TestVersion } from '../turn/types';
import { PRACTICE_DIVERSITY_WINDOW, TOPIC_DIVERSITY_TARGETS } from '../turn/topic-diversity';

const itemsInCategory = (version: TestVersion, categoryId: string): CivicsItem[] =>
  allItems(version).filter(item => item.studyCategoryId === categoryId);

const snapshot = (
  itemId: string,
  attempts: number,
  correctCount: number,
  mastered: boolean,
): MockExamMasterySnapshot => ({ itemId, attempts, correctCount, lastSeenAt: 1_700_000_000_000, mastered });

describe('PLAN-REC-01 PR-02 — legacy recommendation characterization', () => {
  it('L-01 pins the <60% mode rule and never returns Standard', () => {
    expect(recommendLearningMode(0)).toBe('study');
    expect(recommendLearningMode(59)).toBe('study');
    expect(recommendLearningMode(60)).toBe('practice');
    expect(recommendLearningMode(100)).toBe('practice');
    for (const percent of [-1, 0, 59, 60, 101]) {
      expect(['practice', 'study']).toContain(recommendLearningMode(percent));
    }
    expect(recommendationReason('practice', 'en-US')).toBe(
      'A short practice set can reinforce what you know and strengthen recall.',
    );
    expect(recommendationReason('study', 'en-US')).toBe(
      'A guided review can help rebuild the concepts behind missed answers.',
    );
    expect(recommendationReason('practice', 'unsupported-locale')).toBe(recommendationReason('practice', 'en-US'));
  });

  it('L-04 pins that the completion-summary prompt receives no recommendation input', () => {
    const facts = {
      correct: 6,
      incorrect: 4,
      total: 10,
      accuracyPercent: 60,
      passAt: 6,
      passedAtQuestion: 9,
      thresholdReached: true,
    };
    const prompt = buildCompletionSummaryPrompt(facts);
    expect(prompt.user).not.toContain('Recommended next step');
    expect(prompt.user).not.toContain('Practice Mode');
    expect(prompt.system).toContain('Do not recommend a mode, report, next step, decision, or goal.');
  });

  it('L-08 pins the 20/80 buckets, diversity targets and previous-exam summary facts', () => {
    expect(MAX_EXAM_QUESTIONS).toEqual({ '2008': 10, '2020': 20 });
    expect(TOPIC_DIVERSITY_TARGETS).toEqual({
      '2020': { minCategories: 6, maxPerCategory: 3, maxConsecutive: 2 },
      '2008': { minCategories: 5, maxPerCategory: 3, maxConsecutive: 2 },
    });
    expect(PRACTICE_DIVERSITY_WINDOW).toEqual({ '2020': 8, '2008': 10 });

    const mastery = new Map<string, MockExamMasterySnapshot>([
      ['q-001', snapshot('q-001', 3, 3, true)],
      ['q-002', snapshot('q-002', 3, 1, false)],
    ]);
    expect(questionBucket('q-100', mastery)).toBe('new');
    expect(questionBucket('q-001', mastery)).toBe('review');
    expect(questionBucket('q-002', mastery)).toBe('weak');

    // 2008: 10 questions, pass at 6. 2020: 20 questions, pass at 12.
    expect(summarizePreviousExam('2008', { correct_count: 6, incorrect_count: 4 })).toEqual({
      correct: 6,
      incorrect: 4,
      total: 10,
      passed: true,
      endedEarly: false,
      questionIds: [],
    });
    expect(summarizePreviousExam('2020', { correct_count: 11, incorrect_count: 1 })?.passed).toBe(false);
    expect(summarizePreviousExam('2020', { correct_count: 12, incorrect_count: 1 })?.passed).toBe(true);
    expect(summarizePreviousExam('2008', { correct_count: 6, incorrect_count: 1 })?.endedEarly).toBe(true);
    expect(summarizePreviousExam('2008', null)).toBeNull();
  });

  it('L-09 pins seeded lifetime Practice selection and the full-pass cycle notice', () => {
    const categoryId = getStudyCategories('2020')[0].id;
    const first = selectFocusedPracticeQuestion('2020', [categoryId], [], null, { seed: 'session-A' });
    const second = selectFocusedPracticeQuestion('2020', [categoryId], [], null, { seed: 'session-A' });
    expect(second.item.id).toBe(first.item.id);
    expect(first.cycleRestarted).toBe(false);

    const allAsked = itemsInCategory('2020', categoryId).map(item => item.id);
    const restarted = selectFocusedPracticeQuestion('2020', [categoryId], allAsked, null, { seed: 'session-A' });
    expect(restarted.cycleRestarted).toBe(true);
  });

  it('L-10 pins Study bank order and the same cycle notice rule', () => {
    const categoryId = getStudyCategories('2020')[0].id;
    const expectedFirst = itemsInCategory('2020', categoryId)
      .slice()
      .sort((a, b) => (a.number ?? 0) - (b.number ?? 0))[0];
    expect(selectFocusedStudyQuestion('2020', [categoryId], []).item.id).toBe(expectedFirst.id);

    const allAsked = itemsInCategory('2020', categoryId).map(item => item.id);
    const restarted = selectFocusedStudyQuestion('2020', [categoryId], allAsked);
    expect(restarted.cycleRestarted).toBe(true);
    expect(itemsInCategory('2020', categoryId)).toContainEqual(restarted.item);
  });

  it('L-11 pins the legacy random selector and the dead sequential helper', () => {
    const first = getFirstQuestion('2020');
    for (let attempt = 0; attempt < 20; attempt += 1) {
      expect(selectNextQuestion([first.id], '2020').id).not.toBe(first.id);
    }
    const allIds = allItems('2020').map(item => item.id);
    expect(allIds).toContain(selectNextQuestion(allIds, '2020').id);
    expect(getNextSequentialQuestion(first, '2020').number ?? 0).toBe((first.number ?? 0) + 1);
    const last = allItems('2020').slice().sort((a, b) => (a.number ?? 0) - (b.number ?? 0)).at(-1)!;
    expect(getNextSequentialQuestion(last, '2020').number).toBe(1);
  });

  it('L-12 pins the welcome banner prompt asking the model to choose today’s focus', () => {
    const prompt = buildWelcomeBannerPrompt({
      isNewUser: false,
      isFirstVisitToday: true,
      lifetimeStats: {
        answered: 42,
        correct: 30,
        accuracyPct: 71,
        recentlyMissedQuestions: ['What is one responsibility of a U.S. citizen?'],
      },
    });
    expect(prompt.system).toContain('suggest a focus/goal for this session');
    expect(prompt.user).toContain('Recently missed questions (for suggesting today\'s focus):');
    expect(prompt.user).toContain('What is one responsibility of a U.S. citizen?');
  });

  it('L-13 pins the dead greeting prompt’s focus-area suggestion', () => {
    const prompt = buildGreetingPrompt({
      userUtterance: '',
      isFirstSessionToday: true,
      progressReportMarkdown: 'A prior report with weak areas in civics.',
      firstQuestion: getFirstQuestion('2020'),
    });
    expect(prompt.system.replace(/\s+/g, ' ')).toContain(
      'suggest 1-2 specific focus areas based on weak spots mentioned in the report.',
    );
  });

  it('L-14 pins the dead mode-transition prompt’s goal suggestion', () => {
    const prompt = buildModeTransitionPrompt('practice', null, '', '', 'en-US');
    expect(prompt.system).toContain('Suggest one specific, achievable goal for the next short block of practice');
    expect(prompt.system).toContain('random English civics questions, one retry');
  });

  it('L-17 pins the mode-specific progress prompt instructions', () => {
    expect(buildProgressQueryPrompt('facts', 'How am I doing?', undefined, 'standard').system)
      .toContain('Never predict pass or fail, and never say the user passed or failed.');
    expect(buildProgressQueryPrompt('facts', 'How am I doing?', undefined, 'practice').system)
      .toContain('the next ten-answer milestone, and the weekly graded-answer target');
    expect(buildProgressQueryPrompt('facts', 'How am I doing?', undefined, 'study').system)
      .toContain("the learner's position in the sequential question bank");
    expect(buildProgressQueryPrompt('facts', 'How am I doing?').system).not.toContain('This is Practice Mode progress.');
  });

  it('pins 20 starred questions in both bank editions after PR-00', () => {
    expect(allItems('2008')).toHaveLength(100);
    expect(allItems('2020')).toHaveLength(128);
    expect(allItems('2008').filter(item => item.asterisk)).toHaveLength(20);
    expect(allItems('2020').filter(item => item.asterisk)).toHaveLength(20);
  });
});
