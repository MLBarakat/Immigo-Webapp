import { CheckCircle2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { MockExamReview } from '../../../services/apiClient';

interface ReportScorecardProps {
  review: MockExamReview;
}

export function ReportScorecard({ review }: ReportScorecardProps): JSX.Element {
  const { t } = useTranslation('conversation');
  const englishStatus = (passed: boolean | null) => passed === null
    ? t('workspace.examReview.notAdministered')
    : passed
      ? t('workspace.examReview.passed')
      : t('workspace.examReview.needsReview');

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
            {review.scorecard.civics.accuracyPercent}%
          </p>
          <div
            className="mt-3 h-2 overflow-hidden rounded-full bg-immigo-gray-200 dark:bg-gray-700"
            role="progressbar"
            aria-label={t('workspace.examReview.accuracy')}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={review.scorecard.civics.accuracyPercent}
          >
            <div
              className="h-full rounded-full bg-art-blue-600"
              style={{ width: `${review.scorecard.civics.accuracyPercent}%` }}
            />
          </div>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
            {t('workspace.examReview.correct')}
          </p>
          <p className="mt-1 text-2xl font-bold text-emerald-900 dark:text-emerald-100">
            {t('workspace.examReview.scoreOfTotal', {
              score: review.scorecard.civics.correct,
              total: review.scorecard.civics.total,
            })}
          </p>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-900 dark:bg-rose-950/30">
          <p className="text-xs font-semibold uppercase tracking-wide text-rose-800 dark:text-rose-300">
            {t('workspace.examReview.incorrect')}
          </p>
          <p className="mt-1 text-2xl font-bold text-rose-900 dark:text-rose-100">
            {review.scorecard.civics.incorrect}
          </p>
        </div>
      </div>

      <div className="mt-3 rounded-xl border border-art-blue-200 bg-art-blue-50 px-3 py-2 dark:border-blue-900 dark:bg-blue-950/30">
        <p className="text-sm font-semibold text-deep-navy dark:text-white">
          {review.scorecard.civics.thresholdReached
            ? t('workspace.examReview.resultReached', { passAt: review.scorecard.civics.passAt })
            : t('workspace.examReview.resultNotReached', { passAt: review.scorecard.civics.passAt })}
        </p>
        <p className="mt-1 text-xs text-immigo-gray-600 dark:text-gray-300">
          {t('workspace.examReview.passingThreshold', { passAt: review.scorecard.civics.passAt })}
        </p>
      </div>

      {review.scorecard.english.included && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-immigo-gray-200 p-3 text-sm dark:border-gray-700">
            {t('workspace.examReview.englishStatus', {
              section: t('workspace.examReview.readingPractice'),
              status: englishStatus(review.scorecard.english.readingPassed),
            })}
          </div>
          <div className="rounded-xl border border-immigo-gray-200 p-3 text-sm dark:border-gray-700">
            {t('workspace.examReview.englishStatus', {
              section: t('workspace.examReview.writingPractice'),
              status: englishStatus(review.scorecard.english.writingPassed),
            })}
          </div>
        </div>
      )}
      <p className="mt-2 text-xs text-immigo-gray-500 dark:text-gray-400">
        {t('workspace.examReview.scoreDisclaimer')}
      </p>
    </section>
  );
}
