import { BrainCircuit } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { MockExamReview } from '../../../services/apiClient';

interface ReportSummaryProps {
  review: MockExamReview;
}

export function ReportSummary({ review }: ReportSummaryProps): JSX.Element {
  const { t } = useTranslation('conversation');

  return (
    <section className="rounded-2xl border border-blue-100 bg-blue-50/70 p-4 dark:border-blue-900 dark:bg-blue-950/30 sm:p-5">
      <h3 className="mb-2 flex items-center gap-2 font-semibold text-deep-navy dark:text-white">
        <BrainCircuit className="h-5 w-5 text-art-blue-700 dark:text-blue-300" aria-hidden="true" />
        {t('workspace.examReview.overview')}
      </h3>
      <p className="text-sm leading-relaxed text-immigo-gray-700 dark:text-gray-200">
        {review.feedback.summary.trim() ? review.feedback.summary : review.report}
      </p>
      <ul className="mt-3 flex flex-wrap items-center gap-2 text-xs font-medium text-immigo-gray-700 dark:text-gray-200">
        <li
          data-testid="report-question-bank"
          className="whitespace-nowrap rounded-full border border-blue-100 bg-white/70 px-2.5 py-1 dark:border-blue-900 dark:bg-gray-900/40"
        >
          {t('workspace.examReview.questionBank', { version: review.scorecard.testVersion })}
        </li>
        {review.scorecard.durationMinutes !== null && review.scorecard.durationMinutes !== undefined && (
          <li
            data-testid="report-duration"
            className="whitespace-nowrap rounded-full border border-blue-100 bg-white/70 px-2.5 py-1 dark:border-blue-900 dark:bg-gray-900/40"
          >
            {t('workspace.examReview.durationMinutes', { count: review.scorecard.durationMinutes })}
          </li>
        )}
      </ul>
    </section>
  );
}
