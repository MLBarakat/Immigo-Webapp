import { getLocalizedFocusCategories } from '../../../utils/focusCategoryLabels';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Sparkles, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  MAX_FOCUS_CATEGORIES,
  serializeLearningGoal,
} from '../../../constants/focusCategories';
import type { FocusAreaSelection } from '../../FocusAreaCombobox';
import type {
  MockExamReview,
  MockExamReviewDecision,
  MockExamReviewDecisionChoice,
} from '../../../services/apiClient';
import { CardActionGrid } from '../CardActionGrid';
import { ReportDecision } from './ReportDecision';
import { ReportOutcomes } from './ReportOutcomes';
import { ReportScorecard } from './ReportScorecard';
import { ReportStrengths } from './ReportStrengths';
import { ReportSummary } from './ReportSummary';
import { useDirection } from '../../../hooks/useDirection';

export interface InterviewReportContentProps {
  examId: string;
  direction?: 'ltr' | 'rtl';
  onClose: () => void;
  isLoading: boolean;
  review: MockExamReview | null;
  error: string | null;
  decision: MockExamReviewDecision | null;
  showNextStep?: boolean;
  decisionSaving: boolean;
  decisionError: string | null;
  onSaveDecision: (
    choice: MockExamReviewDecisionChoice,
    note: string | null,
  ) => Promise<MockExamReviewDecision | null>;
  onContinueDecision: (decision: MockExamReviewDecision) => Promise<boolean>;
  onRetry: () => void;
  onCardAction?: (action: string) => void;
  onCardError?: (stage: 'load' | 'save' | 'continue') => void;
  onQuestionExpand?: () => void;
}

export function InterviewReportContent({
  examId,
  direction: requestedDirection,
  onClose,
  isLoading,
  review,
  error,
  decision,
  showNextStep = true,
  decisionSaving,
  decisionError,
  onSaveDecision,
  onContinueDecision,
  onRetry,
  onCardAction,
  onCardError,
  onQuestionExpand,
}: InterviewReportContentProps): JSX.Element {
  const { t } = useTranslation('conversation');
  const currentDirection = useDirection();
  const direction = requestedDirection ?? currentDirection;
  const sectionRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const [pendingChoice, setPendingChoice] = useState<MockExamReviewDecisionChoice | null>(null);
  const [selectedFocusIds, setSelectedFocusIds] = useState<string[]>([]);
  const [allFocusAreas, setAllFocusAreas] = useState(true);
  const [locallySavedDecision, setLocallySavedDecision] = useState<MockExamReviewDecision | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [continuing, setContinuing] = useState(false);
  const [continueError, setContinueError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const currentDecision = decision ?? locallySavedDecision;
  // Question outcomes carry only a focus category ID; the report localizes it
  // from the question bank that the interview used.
  const focusTitles = review
    ? Object.fromEntries(
      getLocalizedFocusCategories(review.scorecard.testVersion).map(category => [category.id, category.label]),
    )
    : {};

  useEffect(() => {
    openerRef.current = document.activeElement as HTMLElement;
    headingRef.current?.focus();
  }, []);

  const resetFocusForm = () => {
    setSelectedFocusIds([]);
    setAllFocusAreas(true);
  };

  const close = useCallback((afterSave = false) => {
    if (!afterSave && (saving || decisionSaving || continuing)) return;
    onCardAction?.('close');
    setPendingChoice(null);
    setSelectedFocusIds([]);
    setAllFocusAreas(true);
    setLocalError(null);
    setContinueError(null);
    onClose();
    // Return focus to the element that opened the sheet, if still present.
    openerRef.current?.focus({ preventScroll: true });
    openerRef.current = null;
  }, [saving, decisionSaving, continuing, onCardAction, onClose]);

  useEffect(() => {
    const node = sectionRef.current;
    if (!node) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    node.addEventListener('keydown', handleKeyDown);
    return () => node.removeEventListener('keydown', handleKeyDown);
  }, [close]);

  const choose = (choice: MockExamReviewDecisionChoice) => {
    setPendingChoice(choice);
    resetFocusForm();
    setLocalError(null);
    setContinueError(null);
  };

  const handleFocusSelection = (selection: FocusAreaSelection) => {
    setSelectedFocusIds(selection.selectedIds);
    setAllFocusAreas(selection.allFocusAreas);
    if (selection.allFocusAreas) setSelectedFocusIds([]);
  };

  const applySuggestedFocus = () => {
    const suggestedIds = (review?.suggestedFocus ?? []).map(item => item.id);
    if (suggestedIds.length === 0) return;
    setSelectedFocusIds(suggestedIds.slice(0, MAX_FOCUS_CATEGORIES));
    setAllFocusAreas(false);
  };

  const confirmChoiceFor = (choice: MockExamReviewDecisionChoice): string => {
    switch (choice) {
      case 'practice':
        return t('workspace.examReview.confirmChoicePractice');
      case 'study':
        return t('workspace.examReview.confirmChoiceStudy');
      case 'new_interview':
        return t('workspace.examReview.confirmChoiceNewInterview');
      case 'finish_for_now':
        return t('workspace.examReview.confirmChoiceFinishForNow');
      default:
        return t('workspace.examReview.confirmChoice');
    }
  };

  const continueWithSavedDecision = async (
    savedDecision: MockExamReviewDecision | null = currentDecision,
  ): Promise<boolean> => {
    if (!savedDecision || continuing) return false;
    setContinuing(true);
    setContinueError(null);
    try {
      const continued = await onContinueDecision(savedDecision);
      if (!continued) {
        onCardError?.('continue');
        setContinueError(t('workspace.examReview.continueFailed'));
      }
      return continued;
    } catch {
      onCardError?.('continue');
      setContinueError(t('workspace.examReview.continueFailed'));
      return false;
    } finally {
      setContinuing(false);
    }
  };

  const saveChoice = async () => {
    if (!pendingChoice || saving || decisionSaving) return;
    const needsGoal = pendingChoice === 'practice' || pendingChoice === 'study';
    const note = needsGoal
      ? serializeLearningGoal(
          selectedFocusIds,
          '',
          review?.scorecard.testVersion ?? '2020',
          allFocusAreas,
        )
      : null;
    if (needsGoal && (!note || note.length > 300)) return;

    setSaving(true);
    setLocalError(null);
    onCardAction?.(pendingChoice);
    try {
      const saved = await onSaveDecision(pendingChoice, note);
      if (!saved) {
        onCardError?.('save');
        setLocalError(t('workspace.examReview.saveFailed'));
        return;
      }
      setLocallySavedDecision(saved);
      setPendingChoice(null);
      resetFocusForm();

      if (saved.choice === 'finish_for_now') {
        close(true);
        return;
      }
      if (saved.choice === 'practice' || saved.choice === 'study' || saved.choice === 'new_interview') {
        const continued = await continueWithSavedDecision(saved);
        if (continued) close(true);
      }
    } catch {
      onCardError?.('save');
      setLocalError(t('workspace.examReview.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      ref={sectionRef}
      tabIndex={-1}
      aria-labelledby="exam-review-title"
      aria-busy={isLoading || decisionSaving || saving || continuing}
      dir={direction}
      className="flex min-h-0 max-h-full w-full flex-col rounded-2xl bg-star-white text-start shadow-sm dark:bg-gray-900 overscroll-contain pb-[env(safe-area-inset-bottom)]"
      data-testid="interview-report-card"
    >
      <header className="flex flex-shrink-0 items-center justify-between border-b border-border-subtle bg-gradient-to-r from-blue-50 to-white p-4 dark:from-blue-950/40 dark:to-gray-900 sm:p-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-art-blue-100 text-art-blue-700 dark:bg-blue-900/60 dark:text-blue-200">
            <Sparkles className="h-6 w-6" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2
              ref={headingRef}
              id="exam-review-title"
              tabIndex={-1}
              className="text-xl font-bold text-deep-navy outline-none dark:text-white sm:text-2xl"
            >
              {t('workspace.examReview.title')}
            </h2>
            <p className="mt-0.5 text-sm text-text-secondary">
              {t('workspace.examReview.subtitle')}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => close()}
          disabled={saving || decisionSaving}
          aria-label={t('workspace.examReview.close')}
          className="ms-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-text-secondary transition hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-art-blue-600"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain space-y-5 p-4 sm:space-y-6 sm:p-7">
        {isLoading ? (
          <div className="flex min-h-56 flex-col items-center justify-center text-center text-text-secondary" role="status">
            <Loader2 className="mb-4 h-10 w-10 animate-spin text-art-blue-600" aria-hidden="true" />
            <p className="font-semibold">{t('workspace.examReview.loadingTitle')}</p>
            <p className="mt-1 text-sm">{t('workspace.examReview.loadingBody')}</p>
          </div>
        ) : !review ? (
          <div className="rounded-2xl border border-art-red-200 bg-art-red-50 p-4 text-sm text-art-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200" role="alert">
            <p className="font-semibold">{t('workspace.examReview.errorTitle')}</p>
            <p className="mt-1">{error ?? t('workspace.examReview.loadFailed')}</p>
            <CardActionGrid
              className="mt-3"
              actions={[
                {
                  id: 'retry-load',
                  label: t('workspace.examReview.retry'),
                  onClick: onRetry,
                  variant: 'secondary',
                },
              ]}
            />
          </div>
        ) : (
          <>
            <ReportSummary review={review} />
            <ReportScorecard review={review} />
            <ReportOutcomes
              outcomes={review.questionOutcomes}
              focusTitles={focusTitles}
              onExpand={onQuestionExpand}
            />
            <ReportStrengths feedback={review.feedback} />
            <ReportDecision
              examId={examId}
              review={review}
              showNextStep={showNextStep}
              currentDecision={currentDecision}
              pendingChoice={pendingChoice}
              selectedFocusIds={selectedFocusIds}
              allFocusAreas={allFocusAreas}
              decisionSaving={decisionSaving}
              decisionError={decisionError}
              localError={localError}
              continuing={continuing}
              continueError={continueError}
              saving={saving}
              onChoose={choose}
              onApplySuggestedFocus={applySuggestedFocus}
              onFocusSelection={handleFocusSelection}
              onConfirmChoiceFor={confirmChoiceFor}
              onSaveChoice={() => { void saveChoice(); }}
              onContinueWithSavedDecision={() => {
                void continueWithSavedDecision().then(continued => {
                  if (continued) close(true);
                });
              }}
              onBack={() => {
                setPendingChoice(null);
                resetFocusForm();
                setLocalError(null);
              }}
            />
          </>
        )}
      </main>
    </section>
  );
}
