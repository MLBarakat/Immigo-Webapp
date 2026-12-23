import { getLocalizedFocusCategories } from '../utils/focusCategoryLabels';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, Target } from 'lucide-react';
import {
  MAX_FOCUS_CATEGORIES,
  parseLearningGoal,
  type FocusTestVersion,
} from '../constants/focusCategories';
import { FocusAreaCombobox } from './FocusAreaCombobox';
import type { FocusAreaSelection } from './FocusAreaCombobox';
import { CardFrame } from './cards/CardFrame';

interface FocusOnboardingCardProps {
  mode: 'practice' | 'study';
  testVersion: FocusTestVersion;
  initialGoal: string | null | undefined;
  suggestedFocus?: FocusAreaSelection | null;
  submitting: boolean;
  error: string | null;
  onSubmit: (selection: FocusAreaSelection) => void;
  /** Plan v4 §6 C-1: "about N questions" from the server `nextSet`. */
  nextSet?: { size: number; estMinutes: number } | null;
}

/**
 * Blocking focus card for the first question of Practice/Study. There is no
 * skip path: the learner keeps "All focus areas" or narrows to at most three
 * official categories, then continues into the mode. Since PR-C it is a
 * centred stage card and never replaces the composer.
 */
export function FocusOnboardingCard({
  mode,
  testVersion,
  initialGoal,
  suggestedFocus,
  submitting,
  error,
  onSubmit,
  nextSet = null,
}: FocusOnboardingCardProps) {
  const { t } = useTranslation('conversation');
  const parsed = parseLearningGoal(initialGoal, testVersion);
  // A hand-written "Other" goal has no category to select. The safe default
  // is All focus areas; saving the learner's new choice replaces it only
  // after they press Continue. An engine suggestion is only a local prefill.
  const initialSelection: FocusAreaSelection = suggestedFocus ?? {
    selectedIds: parsed.selectedIds,
    allFocusAreas: parsed.selectedIds.length === 0 ? true : parsed.allFocusAreas,
  };
  const [selectedIds, setSelectedIds] = useState<string[]>(initialSelection.selectedIds);
  const [allFocusAreas, setAllFocusAreas] = useState(initialSelection.allFocusAreas);
  const categories = getLocalizedFocusCategories(testVersion);
  const description = mode === 'practice'
    ? t('workspace.center.focusOnboarding.practiceDescription')
    : t('workspace.center.focusOnboarding.studyDescription');

  const handleChange = (selection: FocusAreaSelection) => {
    setSelectedIds(selection.selectedIds);
    setAllFocusAreas(selection.allFocusAreas);
  };

  return (
    <CardFrame
      id="focus-onboarding-card"
      eyebrow={t(`workspace.right.${mode}.label`)}
      title={t('workspace.center.focusOnboarding.title')}
      subtitle={description}
      tone="brief"
      icon={Target}
    >
      {nextSet && nextSet.size > 0 && (
        <p
          data-p="2"
          className="rounded-xl bg-art-blue-50 px-3.5 py-2 text-[12.5px] font-semibold text-art-blue-800 dark:bg-art-blue-900/30 dark:text-art-blue-100"
        >
          {t('workspace.cards.setSizing.line', {
            count: nextSet.size,
            minutes: nextSet.estMinutes,
          })}
        </p>
      )}
      {suggestedFocus && (
        <p className="text-xs font-semibold text-art-blue-700 dark:text-blue-200">
          {t('workspace.center.focusOnboarding.suggested')}
        </p>
      )}

      <FocusAreaCombobox
        categories={categories}
        selectedIds={selectedIds}
        allFocusAreas={allFocusAreas}
        onChange={handleChange}
        label={t('workspace.right.focusLabel')}
        allLabel={t('workspace.right.allFocusAreas')}
        searchPlaceholder={t('workspace.right.focusSearchPlaceholder')}
        noResultsLabel={t('workspace.right.focusNoResults')}
        limitLabel={count => t('workspace.right.focusLimit', {
          count,
          max: MAX_FOCUS_CATEGORIES,
        })}
        disabled={submitting}
        idPrefix={`focus-onboarding-${mode}`}
      />

      {error && (
        <p role="alert" className="text-sm font-medium text-art-red-700 dark:text-art-red-300">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={() => onSubmit({ selectedIds, allFocusAreas })}
        disabled={submitting}
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-art-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-art-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-art-blue-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-art-blue-600 dark:hover:bg-art-blue-500"
      >
        {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        {submitting
          ? t('workspace.center.focusOnboarding.submitting')
          : t('workspace.center.focusOnboarding.continue')}
      </button>
    </CardFrame>
  );
}
