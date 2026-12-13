import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { MockExamReview } from '../../../services/apiClient';

interface ReportScorecardProps {
  review: MockExamReview;
}

type EnglishOutcome = 'passed' | 'not_passed' | 'skipped' | 'not_required' | null | undefined;

export function ReportScorecard({ review }: ReportScorecardProps): JSX.Element {
  const { t, i18n } = useTranslation('conversation');
  const [showTable, setShowTable] = useState(false);
  // Dates come from the server as ISO strings. Format them in the account
  // locale; an unparseable legacy value is shown as-is rather than crashing.
  const dateLabel = (iso: string): string => {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return iso;
    return new Intl.DateTimeFormat(i18n.language, {
      month: 'short',
      day: 'numeric',
      ...(i18n.language === 'ar-SA' ? { numberingSystem: 'latn' } : {}),
    }).format(parsed);
  };
  const resultLabel = (passed: boolean): string => (passed
    ? t('workspace.examReview.historyPassed')
    : t('workspace.examReview.historyFailed'));
  const englishStatus = (outcome: EnglishOutcome): string => {
    if (outcome === 'passed') return t('workspace.examReview.passed');
    if (outcome === 'not_passed') return t('workspace.examReview.needsReview');
    return t('workspace.examReview.notAdministered');
  };
  const { scorecard } = review;
  const passAt = scorecard.civics.passAt;
  const history = scorecard.history;
  const maxAsked = history && history.length > 0
    ? Math.max(...history.map((entry) => entry.asked))
    : 0;
  const englishDetail = (outcome: EnglishOutcome): string | null => {
    if (outcome === 'skipped') {
      return `${t('workspace.examReview.englishOutcomeSkipped')} · ${t('workspace.examReview.englishSkippedDetail')}`;
    }
    if (outcome === 'not_required') return t('workspace.examReview.englishOutcomeNotRequired');
    return null;
  };

  return (
    <section aria-labelledby="exam-score-title">
      <h3 id="exam-score-title" className="mb-3 flex items-center gap-2 font-semibold text-deep-navy dark:text-white">
        <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
        {t('workspace.examReview.scoreBreakdown')}
      </h3>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-immigo-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
          <p className="text-xs font-semibold uppercase tracking-wide text-immigo-gray-500 dark:text-gray-400">
            {t('workspace.examReview.accuracy')}
          </p>
          <p className="mt-1 text-3xl font-bold text-art-blue-700 dark:text-blue-300">
            {scorecard.civics.accuracyPercent}%
          </p>
          <div
            className="mt-3 h-2 overflow-hidden rounded-full bg-immigo-gray-200 dark:bg-gray-700"
            role="progressbar"
            aria-label={t('workspace.examReview.accuracy')}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={scorecard.civics.accuracyPercent}
          >
            <div
              className="h-full rounded-full bg-art-blue-600"
              style={{ width: `${scorecard.civics.accuracyPercent}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-immigo-gray-500 dark:text-gray-400">
            {t('workspace.examReview.accuracyDefinition')}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
            {t('workspace.examReview.correct')}
          </p>
          <p className="mt-1 text-2xl font-bold text-emerald-900 dark:text-emerald-100">
            {t('workspace.examReview.scoreOfTotal', {
              score: scorecard.civics.correct,
              total: scorecard.civics.total,
            })}
          </p>
          <p className="mt-2 text-xs text-emerald-800 dark:text-emerald-200">
            {t('workspace.examReview.correctDefinition', {
              passAt,
              version: scorecard.testVersion,
            })}
          </p>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-900 dark:bg-rose-950/30">
          <p className="text-xs font-semibold uppercase tracking-wide text-rose-800 dark:text-rose-300">
            {t('workspace.examReview.incorrect')}
          </p>
          <p className="mt-1 text-2xl font-bold text-rose-900 dark:text-rose-100">
            {scorecard.civics.incorrect}
          </p>
          <p className="mt-2 text-xs text-rose-800 dark:text-rose-200">
            {t('workspace.examReview.incorrectDefinition', {
              partial: scorecard.civics.partial ?? 0,
              failAt: scorecard.testVersion === '2008' ? 8 : 7,
            })}
          </p>
        </div>
      </div>

      <div className="mt-3 rounded-xl border border-art-blue-200 bg-art-blue-50 px-3 py-2 dark:border-blue-900 dark:bg-blue-950/30">
        <p className="text-sm font-semibold text-deep-navy dark:text-white">
          {scorecard.civics.thresholdReached
            ? t('workspace.examReview.resultReached', { passAt })
            : t('workspace.examReview.resultNotReached', { passAt })}
        </p>
        <p className="mt-1 text-xs text-immigo-gray-600 dark:text-gray-300">
          {t('workspace.examReview.passingThreshold', { passAt })}
        </p>
      </div>

      {history && history.length > 0 && (
        <div className="mt-3 rounded-2xl border border-immigo-gray-200 p-4 dark:border-gray-700">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-semibold text-deep-navy dark:text-white">
              {t('workspace.examReview.last5Title')}
            </h4>
            <button
              type="button"
              onClick={() => setShowTable((value) => !value)}
              className="min-h-11 rounded-xl border border-art-blue-300 px-3 py-1 text-xs font-semibold text-art-blue-700 hover:bg-art-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-art-blue-600 dark:text-blue-300"
            >
              {showTable
                ? t('workspace.examReview.last5ShowChart')
                : t('workspace.examReview.last5ShowTable')}
            </button>
          </div>
          {showTable ? (
            <table className="mt-3 w-full text-sm">
              <caption className="sr-only">{t('workspace.examReview.last5Title')}</caption>
              <thead>
                <tr>
                  <th scope="col" className="py-1 text-start font-medium text-immigo-gray-600 dark:text-gray-300">
                    {t('workspace.examReview.historyDate')}
                  </th>
                  <th scope="col" className="py-1 text-start font-medium text-immigo-gray-600 dark:text-gray-300">
                    {t('workspace.examReview.historyCorrect')}
                  </th>
                  <th scope="col" className="py-1 text-start font-medium text-immigo-gray-600 dark:text-gray-300">
                    {t('workspace.examReview.historyPassed')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {history.map((entry, index) => (
                  <tr key={`${index}-${entry.completedAt}`} className={entry.isCurrent ? 'font-semibold' : ''}>
                    <td className="py-1">
                      {dateLabel(entry.completedAt)}
                      {entry.isCurrent && (
                        <span className="ms-2 text-xs text-art-blue-700 dark:text-blue-300">
                          {t('workspace.examReview.last5Current')}
                        </span>
                      )}
                    </td>
                    <td className="py-1">{entry.correct}</td>
                    <td className="py-1">{resultLabel(entry.passed)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="relative mt-3 space-y-2">
              <div
                className="pointer-events-none absolute inset-y-0 border-s-2 border-dashed border-emerald-500"
                style={{ insetInlineStart: `${maxAsked > 0 ? (passAt / maxAsked) * 100 : 0}%` }}
                aria-hidden="true"
              />
              <p className="text-xs text-emerald-700 dark:text-emerald-300">
                {t('workspace.examReview.last5PassLine', { passAt })}
              </p>
              <ul className="space-y-1.5" aria-label={t('workspace.examReview.last5Title')}>
                {history.map((entry, index) => (
                    <li key={`${index}-${entry.completedAt}`} className="flex items-center gap-2">
                      <span className="w-24 shrink-0 truncate text-xs text-immigo-gray-600 dark:text-gray-300">
                        {dateLabel(entry.completedAt)}
                        {entry.isCurrent && (
                          <span className="ms-1 font-semibold text-art-blue-700 dark:text-blue-300">
                            {t('workspace.examReview.last5Current')}
                          </span>
                        )}
                      </span>
                      <span
                        className="h-4 rounded-full bg-art-blue-600"
                        style={{ width: `${maxAsked > 0 ? Math.max((entry.correct / maxAsked) * 100, 2) : 0}%` }}
                        aria-hidden="true"
                      />
                      <span className="text-xs font-medium dark:text-gray-200">
                        {entry.correct}
                        <span className={`ms-1 ${entry.passed ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}`}>
                          {resultLabel(entry.passed)}
                        </span>
                      </span>
                    </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {scorecard.english.included && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-immigo-gray-200 p-3 text-sm dark:border-gray-700">
            {t('workspace.examReview.englishStatus', {
              section: t('workspace.examReview.readingPractice'),
              status: englishStatus(scorecard.english.readingOutcome),
            })}
            {englishDetail(scorecard.english.readingOutcome) && (
              <span className="mt-1 block text-xs text-immigo-gray-600 dark:text-gray-400">
                {englishDetail(scorecard.english.readingOutcome)}
              </span>
            )}
          </div>
          <div className="rounded-xl border border-immigo-gray-200 p-3 text-sm dark:border-gray-700">
            {t('workspace.examReview.englishStatus', {
              section: t('workspace.examReview.writingPractice'),
              status: englishStatus(scorecard.english.writingOutcome),
            })}
            {englishDetail(scorecard.english.writingOutcome) && (
              <span className="mt-1 block text-xs text-immigo-gray-600 dark:text-gray-400">
                {englishDetail(scorecard.english.writingOutcome)}
              </span>
            )}
          </div>
        </div>
      )}
      {(review.missedFocusAreas?.length ?? 0) > 0 && (
        <div className="mt-3 rounded-2xl border border-immigo-gray-200 p-4 dark:border-gray-700">
          <h4 className="font-semibold text-deep-navy dark:text-white">{t('workspace.examReview.missedFocusTitle')}</h4>
          <p className="mt-1 text-xs text-immigo-gray-600 dark:text-gray-400">{t('workspace.examReview.missedFocusFootnote')}</p>
          <ul className="mt-3 space-y-2">
            {(review.missedFocusAreas ?? []).map((area) => {
              const correct = Math.max(0, area.asked - area.missed - area.partial);
              const pct = (value: number) => `${(area.asked > 0 ? value / area.asked : 0) * 100}%`;
              return (
                <li key={area.categoryId} className="space-y-1">
                  <div className="flex items-center gap-3">
                    <span className="min-w-0 flex-1 text-sm font-medium text-deep-navy dark:text-white">{area.title}</span>
                    <span className="text-xs text-immigo-gray-600 dark:text-gray-300">
                      {t('workspace.examReview.missedOfAsked', { missed: area.missed, asked: area.asked })}
                    </span>
                  </div>
                  <div
                    className="flex h-2 overflow-hidden rounded-full bg-immigo-gray-200 dark:bg-gray-700"
                    role="img"
                    aria-label={t('workspace.examReview.missedOfAsked', { missed: area.missed, asked: area.asked })}
                  >
                    <span className="h-full bg-status-strong" style={{ width: pct(correct) }} />
                    <span className="h-full bg-status-learning" style={{ width: pct(area.partial) }} />
                    <span className="h-full bg-status-review" style={{ width: pct(area.missed) }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <p className="mt-2 text-xs text-immigo-gray-500 dark:text-gray-400">
        {t('workspace.examReview.scoreDisclaimer')}
      </p>
    </section>
  );
}
