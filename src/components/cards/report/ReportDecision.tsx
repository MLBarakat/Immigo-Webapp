import { getLocalizedFocusCategories } from '../../../utils/focusCategoryLabels';
import { ArrowRight, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  MAX_FOCUS_CATEGORIES,
} from '../../../constants/focusCategories';
import { FocusAreaCombobox } from '../../FocusAreaCombobox';
import type { FocusAreaSelection } from '../../FocusAreaCombobox';
import type {
  MockExamReview,
  MockExamReviewDecision,
  MockExamReviewDecisionChoice,
} from '../../../services/apiClient';

interface ReportDecisionProps {
  examId: string;
  review: MockExamReview;
  showNextStep: boolean;
  currentDecision: MockExamReviewDecision | null;
  pendingChoice: MockExamReviewDecisionChoice | null;
  selectedFocusIds: string[];
  allFocusAreas: boolean;
  decisionSaving: boolean;
  decisionError: string | null;
  localError: string | null;
  continuing: boolean;
  continueError: string | null;
  saving: boolean;
  onChoose: (choice: MockExamReviewDecisionChoice) => void;
  onApplySuggestedFocus: () => void;
  onFocusSelection: (selection: FocusAreaSelection) => void;
  onConfirmChoiceFor: (choice: MockExamReviewDecisionChoice) => string;
  onSaveChoice: () => void;
  onContinueWithSavedDecision: () => void;
  onBack: () => void;
}

const choices: Array<{
  choice: MockExamReviewDecisionChoice;
  titleKey: string;
  descriptionKey: string;
}> = [
  {
    choice: 'practice',
    titleKey: 'workspace.examReview.choices.practiceTitle',
    descriptionKey: 'workspace.examReview.choices.practiceDescription',
  },
  {
    choice: 'study',
    titleKey: 'workspace.examReview.choices.studyTitle',
    descriptionKey: 'workspace.examReview.choices.studyDescription',
  },
  {
    choice: 'new_interview',
    titleKey: 'workspace.examReview.choices.newInterviewTitle',
    descriptionKey: 'workspace.examReview.choices.newInterviewDescription',
  },
  {
    choice: 'finish_for_now',
    titleKey: 'workspace.examReview.choices.finishTitle',
    descriptionKey: 'workspace.examReview.choices.finishDescription',
  },
];

export function ReportDecision({
  examId,
  review,
  showNextStep,
  currentDecision,
  pendingChoice,
  selectedFocusIds,
  allFocusAreas,
  decisionSaving,
  decisionError,
  localError,
  continuing,
  continueError,
  saving,
  onChoose,
  onApplySuggestedFocus,
  onFocusSelection,
  onConfirmChoiceFor,
  onSaveChoice,
  onContinueWithSavedDecision,
  onBack,
}: ReportDecisionProps): JSX.Element | null {
  const { t } = useTranslation('conversation');
  if (!showNextStep) return null;

  const focusCategories = getLocalizedFocusCategories(review.scorecard.testVersion);
  const focusReady = allFocusAreas || selectedFocusIds.length > 0;

  return (
    <section aria-labelledby="exam-next-step-title" className="space-y-4 border-t border-immigo-gray-200 pt-5 dark:border-gray-700">
      <div>
        <h3 id="exam-next-step-title" className="font-semibold text-deep-navy dark:text-white">
          {t('workspace.examReview.nextTitle')}
        </h3>
        <p className="mt-1 text-sm text-immigo-gray-600 dark:text-gray-300">
          {review.feedback.recommendationReason}
        </p>
        {(review.missedFocusAreas?.length ?? 0) > 0 && (
          <div className="mt-2">
            <p className="text-xs font-semibold text-immigo-gray-600 dark:text-gray-300">
              {t('workspace.examReview.basedOnThisInterview')}
            </p>
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
              {(review.missedFocusAreas ?? []).map((area) => (
                <li key={area.categoryId} className="rounded-full bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-950 dark:bg-rose-900/60 dark:text-rose-100">
                  {area.title}
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className="mt-2 text-xs text-immigo-gray-500 dark:text-gray-400">
          {t('workspace.examReview.immutableChoiceNotice')}
        </p>
      </div>

      {currentDecision ? (
        <div className="rounded-2xl border border-art-blue-200 bg-art-blue-50 p-4 dark:border-blue-900 dark:bg-blue-950/30" role="status" aria-live="polite">
          <p className="font-semibold text-deep-navy dark:text-white">{t('workspace.examReview.choiceSaved')}</p>
          <p className="mt-1 text-sm text-immigo-gray-700 dark:text-gray-200">
            {t(`workspace.examReview.savedChoices.${currentDecision.choice}`)}
          </p>
          {currentDecision.note && (
            <p className="mt-2 rounded-xl bg-white/70 p-3 text-sm text-deep-navy dark:bg-black/20 dark:text-gray-100">
              {currentDecision.note}
            </p>
          )}
          {(continueError || decisionError) && (
            <>
              <p className="mt-3 text-sm text-art-red-800 dark:text-red-200" role="alert">
                {continueError ?? decisionError}
              </p>
              <button
                type="button"
                onClick={onContinueWithSavedDecision}
                disabled={continuing}
                className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-art-red-300 px-4 py-2 text-sm font-semibold text-art-red-800 hover:bg-art-red-50 disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-art-red-600"
              >
                {continuing && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {!continuing && t('workspace.examReview.retry')}
              </button>
            </>
          )}
        </div>
      ) : (
        <>
          {pendingChoice ? (
            <div className="space-y-3 rounded-2xl border border-art-blue-200 bg-white p-4 dark:border-blue-900 dark:bg-gray-800">
              <p className="font-semibold text-deep-navy dark:text-white">
                {t(choices.find(item => item.choice === pendingChoice)?.titleKey ?? '')}
              </p>
              {(pendingChoice === 'practice' || pendingChoice === 'study') && (
                <div className="space-y-3">
                  {review.suggestedFocus.length > 0 && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 dark:border-amber-900 dark:bg-amber-950/30">
                      <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">
                        {t('workspace.examReview.suggestedFocusTitle')}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
                        {t('workspace.examReview.suggestedFocusDescription')}
                      </p>
                      <ul className="mt-2 flex flex-wrap gap-1.5">
                        {review.suggestedFocus.map(item => (
                          <li
                            key={item.id}
                            className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-950 dark:bg-amber-900/60 dark:text-amber-100"
                          >
                            {item.label}
                          </li>
                        ))}
                      </ul>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={onApplySuggestedFocus}
                          className="min-h-11 rounded-xl bg-amber-700 px-3 py-2 text-sm font-semibold text-white hover:bg-amber-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700 dark:bg-amber-600 dark:hover:bg-amber-500"
                        >
                          {t('workspace.examReview.useSuggestedFocus')}
                        </button>
                      </div>
                    </div>
                  )}
                  <div>
                    <FocusAreaCombobox
                      categories={focusCategories}
                      selectedIds={selectedFocusIds}
                      allFocusAreas={allFocusAreas}
                      onChange={onFocusSelection}
                      label={t('workspace.examReview.focusCategoriesLabel')}
                      allLabel={t('workspace.examReview.allFocusAreas')}
                      searchPlaceholder={t('workspace.examReview.focusSearchPlaceholder')}
                      noResultsLabel={t('workspace.examReview.focusNoResults')}
                      limitLabel={count => t('workspace.examReview.focusLimit', {
                        count,
                        max: MAX_FOCUS_CATEGORIES,
                      })}
                      idPrefix={`exam-review-focus-${examId}`}
                    />
                  </div>
                </div>
              )}
              <p className="text-xs text-immigo-gray-600 dark:text-gray-300">
                {t(onConfirmChoiceFor(pendingChoice))}
              </p>
              {(decisionError || localError) && (
                <p role="alert" className="text-sm text-art-red-800 dark:text-red-200">
                  {decisionError ?? localError}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onSaveChoice}
                  disabled={saving || decisionSaving || ((pendingChoice === 'practice' || pendingChoice === 'study') && !focusReady)}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-art-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-art-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-art-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {(saving || decisionSaving) && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  {t('workspace.examReview.save')}
                </button>
                <button
                  type="button"
                  onClick={onBack}
                  disabled={saving || decisionSaving}
                  className="min-h-11 rounded-xl px-4 py-2 text-sm font-semibold text-immigo-gray-700 hover:bg-immigo-gray-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-art-blue-600 dark:text-gray-200 dark:hover:bg-gray-700 disabled:opacity-50"
                >
                  {t('workspace.examReview.back')}
                </button>
              </div>
            </div>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {choices.map(({ choice, titleKey, descriptionKey }) => (
                <button
                  type="button"
                  key={choice}
                  onClick={() => onChoose(choice)}
                  className="group min-h-16 rounded-2xl border border-immigo-gray-200 bg-white p-4 text-start transition hover:border-art-blue-400 hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-art-blue-600 dark:border-gray-700 dark:bg-gray-800 dark:hover:border-blue-700 dark:hover:bg-blue-950/40"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-deep-navy dark:text-white">{t(titleKey)}</span>
                    <span className="flex items-center gap-2">
                      {review.feedback.recommendedChoice === choice && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-100">
                          {t('workspace.examReview.recommendedForYou')}
                        </span>
                      )}
                      <ArrowRight className="h-4 w-4 shrink-0 text-art-blue-600 transition group-hover:translate-x-0.5 rtl:rotate-180" aria-hidden="true" />
                    </span>
                  </span>
                  <span className="mt-1 block text-xs leading-relaxed text-immigo-gray-600 dark:text-gray-300">{t(descriptionKey)}</span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {(decisionError || localError) && !currentDecision && !pendingChoice && (
        <p role="alert" className="text-sm text-art-red-800 dark:text-red-200">
          {decisionError ?? localError}
        </p>
      )}
    </section>
  );
}
