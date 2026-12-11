// F-08 / F-17 PR-2: one deterministic facts builder shared by the aggregator
// (stored report_facts) and the recommendation plan (left-panel Progress).
// Every number comes from recorded rows; nothing is projected or invented.

import { getBank, normalizeCategoryId } from '../recommendation/bankAdapter';
import { isCleanFirstTry } from '../recommendation/evidence';
import { localDate } from '../recommendation/time';
import type { LearnerSnapshot, RecommendationPlan } from '../recommendation/types';
import type { ReportFactsV1, ReportLanguage, ReportMode, ReportMostMissed } from './types';

export interface ReportFactsInput {
  snapshot: LearnerSnapshot;
  plan: RecommendationPlan;
  language: ReportLanguage;
  generatedAt: string;
  accountDate: string;
  timezone: string;
  engineMode: 'on' | 'off';
  today: {
    answered: number;
    correct: number;
    partial: number;
    incorrect: number;
    byMode: { mode: ReportMode; answered: number; correct: number }[];
    firstTry: { eligible: number; clean: number } | null;
  };
  last14Days: { date: string; correct: number; partial: number; incorrect: number }[];
  weeklyAnswers: { weekStart: string; answered: number }[];
  bankJourney: ReportFactsV1['bankJourney'];
  baselineStrongByCategory: Record<string, number> | null;
  mostMissed: { categoryId: string; title: string; misses: number; asked: number }[];
  /** PR-2: an unfinished interview today; never a result. */
  simulationInProgress?: ReportFactsV1['simulationInProgress'];
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function mondayStart(date: string): string {
  const value = new Date(`${date}T00:00:00.000Z`);
  const offset = (value.getUTCDay() + 6) % 7;
  return new Date(value.getTime() - offset * DAY_MS).toISOString().slice(0, 10);
}

export function daysLeftInWeek(date: string): number {
  const value = new Date(`${date}T00:00:00.000Z`);
  return 6 - ((value.getUTCDay() + 6) % 7);
}

export interface PlanSnapshotHistoryRow {
  createdAt: string;
  plan: unknown;
}

interface LadderCounts {
  notStarted: number;
  learning: number;
  strong: number;
  reviewAgain: number;
  poolSize: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nonNegative(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;
}

function ladderFromPlan(plan: unknown): LadderCounts | null {
  if (!isRecord(plan) || !isRecord(plan.coverage) || !isRecord(plan.coverage.byStatus)) return null;
  const byStatus = plan.coverage.byStatus;
  return {
    notStarted: nonNegative(byStatus.unseen),
    learning: nonNegative(byStatus.learning) + nonNegative(byStatus.shaky),
    strong: nonNegative(byStatus.mastered) + nonNegative(byStatus.solid),
    reviewAgain: nonNegative(byStatus.lapsed),
    poolSize: nonNegative(plan.coverage.poolSize),
  };
}

/**
 * Bank journey: the last snapshot of each week plus the current plan for the
 * current week. Weeks without a snapshot are omitted, never interpolated.
 */
export function bankJourneyFromSnapshots(
  history: readonly PlanSnapshotHistoryRow[],
  plan: RecommendationPlan,
  accountDate: string,
  timezone: string,
): ReportFactsV1['bankJourney'] {
  const weeks = new Map<string, LadderCounts>();
  const rows = [...history].sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  for (const row of rows) {
    const ladder = ladderFromPlan(row.plan);
    if (!ladder) continue;
    weeks.set(mondayStart(localDate(row.createdAt, timezone)), ladder);
  }
  const current = ladderFromPlan(plan);
  if (current) weeks.set(mondayStart(accountDate), current);
  return [...weeks.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .slice(-8)
    .map(([weekStart, counts]) => ({ weekStart, ...counts }));
}

/** Strong (mastered + solid) per category in the latest snapshot older than 7 days. */
export function strongBaselineByCategory(
  row: PlanSnapshotHistoryRow | null,
): Record<string, number> | null {
  if (!row || !isRecord(row.plan) || !Array.isArray(row.plan.categories)) return null;
  const baseline: Record<string, number> = {};
  for (const category of row.plan.categories) {
    if (!isRecord(category) || typeof category.categoryId !== 'string'
      || !isRecord(category.statusCounts)) continue;
    baseline[category.categoryId] = nonNegative(category.statusCounts.mastered)
      + nonNegative(category.statusCounts.solid);
  }
  return Object.keys(baseline).length > 0 ? baseline : null;
}

/**
 * Most-missed focus areas across the recent simulations. Only recorded
 * incorrect/partial answers count; the item is mapped through the active bank.
 */
export function mostMissedFromAnswers(
  answers: readonly { itemId: string; verdict: string }[],
  plan: RecommendationPlan,
): ReportMostMissed {
  const version = plan.examFormat.testVersion;
  const bank = getBank(version);
  const itemById = new Map(bank.items.map((item) => [item.id, item]));
  const titles = new Map<string, string>();
  for (const category of bank.categories) titles.set(category.id, category.title);
  for (const category of plan.categories) titles.set(category.categoryId, category.title);

  const counts = new Map<string, { misses: number; asked: number }>();
  for (const answer of answers) {
    const categoryId = normalizeCategoryId(itemById.get(answer.itemId)?.studyCategoryId, version);
    if (!categoryId) continue;
    const bucket = counts.get(categoryId) ?? { misses: 0, asked: 0 };
    bucket.asked += 1;
    if (answer.verdict === 'incorrect' || answer.verdict === 'partial') bucket.misses += 1;
    counts.set(categoryId, bucket);
  }

  return [...counts.entries()]
    .filter(([, bucket]) => bucket.misses > 0)
    .map(([categoryId, bucket]) => ({
      categoryId,
      title: titles.get(categoryId) ?? categoryId,
      ...bucket,
    }))
    .sort((left, right) => right.misses - left.misses
      || right.asked - left.asked
      || left.categoryId.localeCompare(right.categoryId))
    .slice(0, 2);
}

function addDays(date: string, days: number): string {
  return new Date(new Date(`${date}T00:00:00.000Z`).getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

export function completedSimulations(snapshot: LearnerSnapshot, plan: RecommendationPlan) {
  const format = plan.examFormat;
  return snapshot.mockExams
    .filter((exam) => exam.status === 'completed' && exam.completedAt !== null)
    .filter((exam) => {
      const correct = exam.correctCount ?? 0;
      const incorrect = exam.incorrectCount ?? 0;
      return correct >= format.passMark
        || incorrect >= format.failAtIncorrect
        || correct + incorrect >= format.questionsAsked;
    })
    .sort((left, right) => (left.completedAt ?? '').localeCompare(right.completedAt ?? ''));
}

export function firstTryWindow(snapshot: LearnerSnapshot, now: string) {
  const cutoff = new Date(now).getTime() - 30 * DAY_MS;
  const eligible = snapshot.gradedAnswers.filter((answer) =>
    answer.attemptNumber !== null && new Date(answer.createdAt).getTime() >= cutoff);
  const clean = eligible.filter(isCleanFirstTry).length;
  const byWeek = new Map<string, { eligible: number; clean: number }>();
  for (const answer of eligible) {
    const weekStart = mondayStart(localDate(answer.createdAt, snapshot.accountTimezone));
    const bucket = byWeek.get(weekStart) ?? { eligible: 0, clean: 0 };
    bucket.eligible += 1;
    if (isCleanFirstTry(answer)) bucket.clean += 1;
    byWeek.set(weekStart, bucket);
  }
  return {
    eligible: eligible.length,
    clean,
    weekly: [...byWeek.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .filter(([, bucket]) => bucket.eligible >= 10)
      .map(([weekStart, bucket]) => ({ weekStart, ...bucket })),
  };
}

export function buildReviewSummary(
  plan: RecommendationPlan,
  timezone: string,
  accountDate: string,
): NonNullable<ReportFactsV1['reviews']> {
  const dueByDate = new Map<string, number>();
  for (const item of Object.values(plan.items)) {
    if (!item.dueAt) continue;
    const date = localDate(item.dueAt, timezone);
    dueByDate.set(date, (dueByDate.get(date) ?? 0) + 1);
  }
  return {
    dueNow: plan.categories.reduce((total, category) => total + category.dueCount, 0),
    reviewAgain: plan.coverage.byStatus.lapsed,
    next7: Array.from({ length: 7 }, (_, index) => {
      const date = addDays(accountDate, index);
      return { date, count: dueByDate.get(date) ?? 0 };
    }),
  };
}

export function buildSimulations(
  snapshot: LearnerSnapshot,
  plan: RecommendationPlan,
  mostMissed: ReportMostMissed,
): NonNullable<ReportFactsV1['simulations']> | null {
  const completed = completedSimulations(snapshot, plan);
  if (completed.length === 0) return null;
  const recent = completed.slice(-5).map((exam) => ({
    completedAt: exam.completedAt ?? '',
    correct: exam.correctCount ?? 0,
    incorrect: exam.incorrectCount ?? 0,
    passed: (exam.correctCount ?? 0) >= plan.examFormat.passMark,
  }));
  return {
    passMark: plan.examFormat.passMark,
    questionsAsked: plan.examFormat.questionsAsked,
    recent,
    mostMissed: recent.length >= 2 ? mostMissed.slice(0, 2) : [],
  };
}

export function computeReportFacts(input: ReportFactsInput): ReportFactsV1 {
  const { snapshot, plan } = input;
  const learnerTarget = snapshot.settings.weeklyTarget;
  const recommendedTarget = plan.pacing.proposedWeeklyTarget;
  const target = learnerTarget ?? recommendedTarget ?? null;

  const focusAreas = plan.categories.map((category) => {
    const counts = category.statusCounts;
    const strong = counts.mastered + counts.solid;
    const baseline = input.baselineStrongByCategory?.[category.categoryId];
    return {
      categoryId: category.categoryId,
      title: category.title,
      poolSize: category.poolSize,
      seen: category.seen,
      notStarted: counts.unseen,
      learning: counts.learning + counts.shaky,
      strong,
      reviewAgain: counts.lapsed,
      due: category.dueCount,
      strongDelta7d: baseline === undefined ? null : strong - baseline,
    };
  });

  const completed = completedSimulations(snapshot, plan);
  const englishResults = completed.slice(-5);
  const reading = englishResults
    .map((exam) => exam.readingPassed)
    .filter((value): value is boolean => value !== null);
  const writing = englishResults
    .map((exam) => exam.writingPassed)
    .filter((value): value is boolean => value !== null);

  return {
    v: 1,
    generatedAt: input.generatedAt,
    accountDate: input.accountDate,
    timezone: input.timezone,
    language: input.language,
    testVersion: plan.examFormat.testVersion,
    engineMode: input.engineMode,
    today: input.today,
    last14Days: input.last14Days,
    weeklyGoal: {
      weeks: input.weeklyAnswers,
      target,
      targetSource: learnerTarget !== null ? 'learner' : recommendedTarget !== null ? 'recommended' : null,
      daysLeftInWeek: daysLeftInWeek(input.accountDate),
    },
    bankJourney: input.bankJourney,
    focusAreas,
    reviews: input.engineMode === 'on'
      ? buildReviewSummary(plan, snapshot.accountTimezone, input.accountDate)
      : null,
    simulations: buildSimulations(snapshot, plan, input.mostMissed),
    firstTry30d: firstTryWindow(snapshot, input.generatedAt),
    english: plan.english.required
      ? { required: true, reading, writing }
      : null,
    ...(input.simulationInProgress ? { simulationInProgress: input.simulationInProgress } : {}),
  };
}
