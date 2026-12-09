export type TestVersion = '2008' | '2020';
export type CivicsVerdict = 'correct' | 'partial' | 'incorrect';
export type EnglishVerdict = CivicsVerdict | 'uncertain';

export interface SessionGradedRow {
  id?: string;
  item_id: string;
  test_version: string;
  verdict: CivicsVerdict;
  created_at: string;
}

export interface EnglishAttemptRow {
  section: 'reading' | 'writing';
  verdict: EnglishVerdict;
}

export interface EnglishEvaluation {
  correct: number;
  incorrect: number;
  uncertain: number;
  attempts: number;
  accuracyPct: number | null;
}

export interface SessionEvaluation {
  accuracyPct: number | null;
  completenessPct: number | null;
  uniqueItems: number;
  attempts: number;
  byItem: Array<{ itemId: string; verdict: CivicsVerdict }>;
  bankTotal: number;
  capped: boolean;
  segments: { correct: number; partial: number; incorrect: number; ungraded: number };
  /** §5 W-3: attempt-level counts for today's answers bar (not per unique item). */
  answerCounts: { correct: number; partial: number; incorrect: number };
  english: { reading: EnglishEvaluation; writing: EnglishEvaluation };
}

const BANK_TOTALS: Record<TestVersion, number> = { '2008': 100, '2020': 128 };

function makeEnglishEvaluation(rows: EnglishAttemptRow[], section: EnglishAttemptRow['section']): EnglishEvaluation {
  const attempts = rows.filter((row) => row.section === section);
  const correct = attempts.filter((row) => row.verdict === 'correct').length;
  const incorrect = attempts.filter((row) => row.verdict === 'incorrect').length;
  const uncertain = attempts.filter((row) => row.verdict === 'uncertain').length;
  const graded = correct + incorrect;
  return {
    correct,
    incorrect,
    uncertain,
    attempts: attempts.length,
    accuracyPct: graded > 0 ? Math.round((correct / graded) * 100) : null,
  };
}

/** Builds metrics only from committed civics and English verdict rows. */
export function computeSessionEvaluation(
  civicsRows: SessionGradedRow[],
  englishRows: EnglishAttemptRow[],
  testVersion: TestVersion,
): SessionEvaluation {
  const rows = civicsRows
    .filter((row) => row.test_version === testVersion)
    .slice()
    .sort((left, right) => right.created_at.localeCompare(left.created_at)
      || (right.id ?? '').localeCompare(left.id ?? ''));
  const attempts = rows.length;
  const correct = rows.filter((row) => row.verdict === 'correct').length;
  const partial = rows.filter((row) => row.verdict === 'partial').length;
  const incorrect = rows.filter((row) => row.verdict === 'incorrect').length;
  const accuracyCount = correct + partial + incorrect;
  const completenessCount = correct + partial;
  const latestByItem = new Map<string, CivicsVerdict>();

  for (const row of rows) {
    if (!latestByItem.has(row.item_id)) latestByItem.set(row.item_id, row.verdict);
  }

  const bankTotal = BANK_TOTALS[testVersion];
  const byItem = [...latestByItem.entries()]
    .slice(0, bankTotal)
    .map(([itemId, verdict]) => ({ itemId, verdict }));
  const segments = {
    correct: byItem.filter((item) => item.verdict === 'correct').length,
    partial: byItem.filter((item) => item.verdict === 'partial').length,
    incorrect: byItem.filter((item) => item.verdict === 'incorrect').length,
    ungraded: Math.max(0, bankTotal - byItem.length),
  };

  return {
    accuracyPct: accuracyCount > 0 ? Math.round((correct / accuracyCount) * 100) : null,
    completenessPct: completenessCount > 0 ? Math.round((correct / completenessCount) * 100) : null,
    uniqueItems: byItem.length,
    attempts,
    byItem,
    bankTotal,
    capped: latestByItem.size > bankTotal,
    segments,
    answerCounts: { correct, partial, incorrect },
    english: {
      reading: makeEnglishEvaluation(englishRows, 'reading'),
      writing: makeEnglishEvaluation(englishRows, 'writing'),
    },
  };
}

