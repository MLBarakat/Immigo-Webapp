import { Target } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { MockExamReview } from '../../../services/apiClient';

interface ReportStrengthsProps {
  feedback: MockExamReview['feedback'];
}

export function ReportStrengths({ feedback }: ReportStrengthsProps): JSX.Element {
  const { t } = useTranslation('conversation');

  return (
    <section aria-labelledby="exam-focus-title">
      <h3 id="exam-focus-title" className="mb-3 flex items-center gap-2 font-semibold text-deep-navy dark:text-white">
        <Target className="h-5 w-5 text-amber-600 dark:text-amber-300" aria-hidden="true" />
        {t('workspace.examReview.strengthsAndFocus')}
      </h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
          <h4 className="mb-2 text-sm font-semibold text-emerald-900 dark:text-emerald-200">
            {t('workspace.examReview.strengths')}
          </h4>
          <ul className="list-inside list-disc space-y-1.5 text-sm text-emerald-900 dark:text-emerald-100">
            {feedback.strengths.map((item, index) => <li key={`strength-${index}`}>{item}</li>)}
          </ul>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/30">
          <h4 className="mb-2 text-sm font-semibold text-amber-950 dark:text-amber-200">
            {t('workspace.examReview.focusAreas')}
          </h4>
          <ul className="list-inside list-disc space-y-1.5 text-sm text-amber-950 dark:text-amber-100">
            {feedback.suggestions.map((item, index) => <li key={`suggestion-${index}`}>{item}</li>)}
          </ul>
        </div>
      </div>
    </section>
  );
}
