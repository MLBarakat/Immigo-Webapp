import { useState } from 'react';
import { CircleHelp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { MockExamQuestionOutcome } from '../../../services/apiClient';

interface ReportOutcomesProps {
  outcomes: MockExamQuestionOutcome[];
  /** Maps a question's focus category ID to its localized title. */
  focusTitles?: Record<string, string>;
  onExpand?: () => void;
}

function outcomeClass(verdict: MockExamQuestionOutcome['verdict']): string {
  if (verdict === 'correct') {
    return 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100';
  }
  if (verdict === 'partial') {
    return 'border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100';
  }
  return 'border-rose-200 bg-rose-50 text-rose-950 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-100';
}

export function ReportOutcomes({ outcomes, focusTitles, onExpand }: ReportOutcomesProps): JSX.Element {
  const { t } = useTranslation('conversation');
  const [expanded, setExpanded] = useState(false);

  return (
    <section tabIndex={-1} aria-labelledby="exam-questions-title" className="scroll-mt-3">
      <details
        open={expanded}
        onToggle={event => {
          setExpanded(event.currentTarget.open);
          if (event.currentTarget.open) onExpand?.();
        }}
        className="overflow-hidden rounded-2xl border border-immigo-gray-200 dark:border-gray-700"
      >
        <summary id="exam-questions-title" className="flex min-h-12 cursor-pointer list-none items-center gap-2 p-4 font-semibold text-deep-navy focus-visible:outline focus-visible:outline-2 focus-visible:outline-art-blue-600 dark:text-white">
          <CircleHelp className="h-5 w-5 text-art-blue-600 dark:text-blue-300" aria-hidden="true" />
          <span>{t('workspace.examReview.questionByQuestion')}</span>
          <span className="ms-auto text-xs font-normal text-immigo-gray-500 dark:text-gray-400">
            {outcomes.length}
          </span>
        </summary>
        <ol className="space-y-3 border-t border-immigo-gray-200 p-4 dark:border-gray-700">
          {outcomes.map((outcome, index) => (
            <li key={`${index}-${outcome.question}`} className={`rounded-xl border p-4 ${outcomeClass(outcome.verdict)}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="min-w-0 flex-1 text-sm font-medium">{outcome.question}</p>
                <span className="shrink-0 rounded-full bg-white/70 px-2.5 py-1 text-xs font-semibold dark:bg-black/20">
                  {t(`workspace.examReview.verdicts.${outcome.verdict}`)}
                </span>
              </div>
              {outcome.verdict === 'partial' && (
                <p className="mt-2 text-xs font-medium">
                  {t('workspace.examReview.partialCountedIncorrect')}
                </p>
              )}
              {outcome.focusCategoryId && focusTitles?.[outcome.focusCategoryId] && (
                <p className="mt-1.5 text-xs text-immigo-gray-600 dark:text-gray-300">
                  <span className="font-semibold">{t('workspace.examReview.focusAreaLabel')}: </span>
                  {focusTitles[outcome.focusCategoryId]}
                </p>
              )}
              {outcome.youSaid && outcome.youSaid.length > 0 && (
                <p className="mt-2 text-xs leading-relaxed">
                  <span className="font-semibold">{t('workspace.examReview.youSaid')}: </span>
                  &ldquo;{outcome.youSaid[0]}&rdquo;
                  {outcome.youSaid.length > 1 && (
                    <> {t('workspace.examReview.youSaidThen')}: &ldquo;{outcome.youSaid[1]}&rdquo;</>
                  )}
                </p>
              )}
              {outcome.acceptableAnswers && outcome.acceptableAnswers.length > 0 && (
                <p className="mt-2 text-xs leading-relaxed">
                  <span className="font-semibold">{t('workspace.examReview.acceptableAnswers')}: </span>
                  {outcome.acceptableAnswers.join(', ')}
                </p>
              )}
            </li>
          ))}
          {outcomes.length === 0 && (
            <li className="text-sm text-immigo-gray-600 dark:text-gray-300">
              {t('workspace.examReview.noQuestionOutcomes')}
            </li>
          )}
        </ol>
      </details>
    </section>
  );
}
