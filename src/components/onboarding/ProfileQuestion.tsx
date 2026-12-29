import { useTranslation } from 'react-i18next';
import { OptionGlyph } from './OptionGlyph';
import { handleRadioGroupKeys } from './radioGroupKeys';
import type { OnboardingOption } from './optionConfig';

const RADIO_DOT = 'grid h-[1.15rem] w-[1.15rem] shrink-0 place-items-center rounded-full border-2 bg-white';
const FOCUS_RING = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-art-blue-600';

function RadioDot({ selected, className = '' }: { selected: boolean; className?: string }): JSX.Element {
  return (
    <span
      aria-hidden="true"
      className={`${RADIO_DOT} ${className} ${selected ? 'border-art-blue-600 after:h-[0.55rem] after:w-[0.55rem] after:rounded-full after:bg-art-blue-600' : 'border-[#C8D0DC]'}`}
    />
  );
}

export interface ProfileQuestionProps {
  /** 1-based number shown in the step badge. */
  index: number;
  textKey: string;
  options: readonly OnboardingOption[];
  selectedValue?: string;
  onSelect: (option: OnboardingOption) => void;
  /** Disables every option while the answer is being saved. */
  disabled?: boolean;
  /** Compact styling for the right-panel editor. */
  variant?: 'onboarding' | 'panel';
}

/**
 * One learner-profile question with its option boxes (§5 W-8).
 *
 * Extracted verbatim from the working LearningGoalStep so the Welcome Modal and
 * the right-panel editor render the same choices and keyboard behaviour.
 */
export function ProfileQuestion({
  index,
  textKey,
  options,
  selectedValue,
  onSelect,
  disabled = false,
  variant = 'onboarding',
}: ProfileQuestionProps): JSX.Element {
  const { t, i18n } = useTranslation();
  const isRtl = i18n.language === 'ar-SA';
  const isPanel = variant === 'panel';

  return (
    <section
      className={isPanel
        ? 'rounded-xl border-[1.5px] border-[#D6E2F5] bg-white p-2.5 dark:border-gray-600 dark:bg-gray-900'
        : 'rounded-2xl border-[1.5px] border-[#D6E2F5] bg-white p-3.5 shadow-[0_6px_18px_rgba(30,58,138,0.07)]'}
      aria-label={t(textKey)}
    >
      <div className="mb-3 flex items-center gap-2.5">
        <span aria-hidden="true" className="grid h-[1.6rem] w-[1.6rem] shrink-0 place-items-center rounded-full bg-art-blue-800 text-[0.8rem] font-extrabold text-white">
          {index}
        </span>
        <h2 className={isPanel ? 'text-sm font-extrabold leading-tight tracking-tight' : 'text-[1.05rem] font-extrabold leading-tight tracking-tight'}>
          {t(textKey)}
        </h2>
      </div>
      <div
        role="radiogroup"
        aria-label={t(textKey)}
        onKeyDown={(event) => handleRadioGroupKeys(event, isRtl)}
        tabIndex={0}
        className="grid grid-cols-2 gap-2.5"
      >
        {options.map((option, optionIndex) => {
          const isSelected = selectedValue === option.value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={disabled}
              tabIndex={isSelected || (selectedValue === undefined && optionIndex === 0) ? 0 : -1}
              onClick={() => onSelect(option)}
              className={`relative flex flex-col items-start gap-2 rounded-xl border p-2.5 text-start disabled:opacity-60 ${FOCUS_RING} ${isPanel ? 'min-h-[4.6rem]' : 'min-h-[6.4rem]'} ${
                isSelected ? 'border-2 border-art-blue-600 bg-art-blue-50' : 'border-[#E5E9F0] bg-[#FBFCFE] hover:border-art-blue-300'
              }`}
            >
              <RadioDot selected={isSelected} className="absolute end-2.5 top-2.5" />
              <span className={`grid place-items-center rounded-xl text-art-blue-800 ${isPanel ? 'h-[1.9rem] w-[1.9rem]' : 'h-[2.45rem] w-[2.45rem]'} ${isSelected ? 'bg-white' : 'bg-[#EEF2F8]'}`}>
                <OptionGlyph option={option} iconClassName={isPanel ? 'h-[1.25rem] w-[1.25rem]' : 'h-[1.6rem] w-[1.6rem]'} />
              </span>
              <span className={`pe-5 font-bold leading-[1.28] ${isPanel ? 'text-[0.78rem]' : 'text-[0.86rem]'}`}>{t(option.labelKey)}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
