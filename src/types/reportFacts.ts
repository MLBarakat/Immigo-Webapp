// F-08 PR-2: client mirror of the server's ReportFactsV1. The validator is
// deliberately strict: a malformed block renders as markdown only.

export type ReportLanguage = 'en-US' | 'es-ES' | 'fr-FR' | 'ar-SA';
export type ReportTestVersion = '2008' | '2020';
export type ReportMode = 'standard' | 'practice' | 'study';

export interface ReportFactsV1 {
  v: 1;
  generatedAt: string;
  accountDate: string;
  timezone: string;
  language: ReportLanguage;
  testVersion: ReportTestVersion;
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
  weeklyGoal: {
    weeks: { weekStart: string; answered: number }[];
    target: number | null;
    targetSource: 'learner' | 'recommended' | null;
    daysLeftInWeek: number;
  };
  bankJourney: {
    weekStart: string;
    notStarted: number;
    learning: number;
    strong: number;
    reviewAgain: number;
    poolSize: number;
  }[];
  focusAreas: {
    categoryId: string;
    title: string;
    poolSize: number;
    seen: number;
    notStarted: number;
    learning: number;
    strong: number;
    reviewAgain: number;
    due: number;
    strongDelta7d: number | null;
  }[];
  reviews: {
    dueNow: number;
    reviewAgain: number;
    next7: { date: string; count: number }[];
  } | null;
  simulations: {
    passMark: number;
    questionsAsked: number;
    recent: { completedAt: string; correct: number; incorrect: number; passed: boolean }[];
    mostMissed: { categoryId: string; title: string; misses: number; asked: number }[];
  } | null;
  firstTry30d: {
    eligible: number;
    clean: number;
    weekly: { weekStart: string; eligible: number; clean: number }[];
  } | null;
  english: { required: boolean; reading: boolean[]; writing: boolean[] } | null;
  /** PR-2: an unfinished interview; optional so old stored facts stay valid. */
  simulationInProgress?: {
    answered: number;
    testVersion: ReportTestVersion;
  } | null;
}

export const REPORT_FACTS_MAX_BYTES = 24576;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isCountArray(value: unknown, keys: readonly string[]): boolean {
  return Array.isArray(value) && value.every((entry) => isRecord(entry) && keys.every((key) => isCount(entry[key])));
}

function isMode(value: unknown): value is ReportMode {
  return value === 'standard' || value === 'practice' || value === 'study';
}

export function parseReportFacts(value: unknown): ReportFactsV1 | null {
  if (!isRecord(value) || value.v !== 1) return null;
  if (!isString(value.generatedAt) || !isString(value.accountDate) || !isString(value.timezone)) return null;
  if (value.language !== 'en-US' && value.language !== 'es-ES' && value.language !== 'fr-FR' && value.language !== 'ar-SA') return null;
  if (value.testVersion !== '2008' && value.testVersion !== '2020') return null;
  if (value.engineMode !== 'on' && value.engineMode !== 'off') return null;

  const today = value.today;
  if (!isRecord(today)
    || !isCount(today.answered) || !isCount(today.correct) || !isCount(today.partial) || !isCount(today.incorrect)
    || !Array.isArray(today.byMode)
    || !today.byMode.every((row) => isRecord(row) && isMode(row.mode) && isCount(row.answered) && isCount(row.correct))) return null;
  if (today.firstTry !== null
    && (!isRecord(today.firstTry) || !isCount(today.firstTry.eligible) || !isCount(today.firstTry.clean))) return null;

  if (!isCountArray(value.last14Days, ['correct', 'partial', 'incorrect'])) return null;
  if (!(value.last14Days as unknown[]).every((row) => isRecord(row) && isString(row.date))) return null;

  const goal = value.weeklyGoal;
  if (!isRecord(goal)
    || !isCountArray(goal.weeks, ['answered'])
    || !(goal.weeks as unknown[]).every((row) => isRecord(row) && isString(row.weekStart))
    || !isCount(goal.daysLeftInWeek)) return null;
  if (goal.target !== null && !isCount(goal.target)) return null;
  if (goal.targetSource !== null && goal.targetSource !== 'learner' && goal.targetSource !== 'recommended') return null;

  if (!Array.isArray(value.bankJourney)) return null;
  if (!value.bankJourney.every((row) => isRecord(row)
    && isString(row.weekStart)
    && isCount(row.notStarted) && isCount(row.learning) && isCount(row.strong)
    && isCount(row.reviewAgain) && isCount(row.poolSize))) return null;

  if (!Array.isArray(value.focusAreas)) return null;
  if (!value.focusAreas.every((row) => isRecord(row)
    && isString(row.categoryId) && isString(row.title)
    && isCount(row.poolSize) && isCount(row.seen) && isCount(row.notStarted)
    && isCount(row.learning) && isCount(row.strong) && isCount(row.reviewAgain)
    && isCount(row.due)
    && (row.strongDelta7d === null || typeof row.strongDelta7d === 'number'))) return null;

  if (value.reviews !== null) {
    const reviews = value.reviews;
    if (!isRecord(reviews) || !isCount(reviews.dueNow) || !isCount(reviews.reviewAgain)) return null;
    if (!isCountArray(reviews.next7, ['count'])) return null;
    if (!(reviews.next7 as unknown[]).every((row) => isRecord(row) && isString(row.date))) return null;
  }

  if (value.simulations !== null) {
    const sims = value.simulations;
    if (!isRecord(sims) || !isCount(sims.passMark) || !isCount(sims.questionsAsked)) return null;
    if (!Array.isArray(sims.recent) || !sims.recent.every((row) => isRecord(row)
      && isString(row.completedAt) && isCount(row.correct) && isCount(row.incorrect)
      && typeof row.passed === 'boolean')) return null;
    if (!Array.isArray(sims.mostMissed) || !sims.mostMissed.every((row) => isRecord(row)
      && isString(row.categoryId) && isString(row.title)
      && isCount(row.misses) && isCount(row.asked))) return null;
  }

  if (value.firstTry30d !== null) {
    const firstTry = value.firstTry30d;
    if (!isRecord(firstTry) || !isCount(firstTry.eligible) || !isCount(firstTry.clean)) return null;
    if (!isCountArray(firstTry.weekly, ['eligible', 'clean'])) return null;
    if (!(firstTry.weekly as unknown[]).every((row) => isRecord(row) && isString(row.weekStart))) return null;
  }

  if (value.english !== null) {
    const english = value.english;
    if (!isRecord(english) || typeof english.required !== 'boolean') return null;
    if (!Array.isArray(english.reading) || !english.reading.every((entry) => typeof entry === 'boolean')) return null;
    if (!Array.isArray(english.writing) || !english.writing.every((entry) => typeof entry === 'boolean')) return null;
  }

  // PR-2: tolerated (not required) so reports written before it still parse.
  if (value.simulationInProgress !== undefined && value.simulationInProgress !== null) {
    const inProgress = value.simulationInProgress;
    if (!isRecord(inProgress) || !isCount(inProgress.answered)) return null;
    if (inProgress.testVersion !== '2008' && inProgress.testVersion !== '2020') return null;
  }

  return value as unknown as ReportFactsV1;
}

export function reportFactsSize(facts: ReportFactsV1): number {
  return new TextEncoder().encode(JSON.stringify(facts)).length;
}
