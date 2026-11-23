import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Check,
  ChevronRight,
  X,
  ArrowLeft,
  Mic,
  Zap,
  BookOpen,
  Loader2,
} from 'lucide-react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import type { SimulationMode } from '../context/conversationContextTypes';

import ImmigoLogo from '../assets/immigo_logo.svg';
import WelcomeBackgroundTop from '../assets/immigo_welcome_background_top.svg';
import WelcomeBackgroundBottom from '../assets/immigo_welcome_background_bottom.svg';

export interface WelcomeModalProps {
  userName?: string;
  initialStep?: 'welcome' | 'mode';
  /** Fires when advancing from the welcome step to the mode step. */
  onStart?: () => void;
  /** Fires when returning from the mode step to the welcome step. */
  onBack?: () => void;
  /** Fires on X, Escape, and both Skip affordances. */
  onClose: () => void;
  /** Fires when a Learning Mode card is selected. */
  onSelectMode: (mode: SimulationMode) => void;
  /** Fires when the learner chooses to skip without saving. */
  onSkip?: () => void;
  /** Persistence is in flight; actions are disabled. */
  saving?: boolean;
  /** Persistence failed; show the error panel with Retry / Continue anyway. */
  saveError?: string | null;
  onRetry?: () => void;
  onContinueAnyway?: () => void;
}

const MODES: Array<{
  mode: SimulationMode;
  labelKey: 'welcome.modes.standard.label' | 'welcome.modes.practice.label' | 'welcome.modes.study.label';
  descriptionKey: 'welcome.modes.standard.description' | 'welcome.modes.practice.description' | 'welcome.modes.study.description';
  badgeKey: 'welcome.modes.standard.badge' | null;
  icon: React.ElementType;
  accent: string;
}> = [
  {
    mode: 'standard',
    labelKey: 'welcome.modes.standard.label',
    descriptionKey: 'welcome.modes.standard.description',
    badgeKey: 'welcome.modes.standard.badge',
    icon: Mic,
    accent: 'art-blue',
  },
  {
    mode: 'practice',
    labelKey: 'welcome.modes.practice.label',
    descriptionKey: 'welcome.modes.practice.description',
    badgeKey: null,
    icon: Zap,
    accent: 'amber',
  },
  {
    mode: 'study',
    labelKey: 'welcome.modes.study.label',
    descriptionKey: 'welcome.modes.study.description',
    badgeKey: null,
    icon: BookOpen,
    accent: 'emerald',
  },
];

const ACCENT_CLASSES: Record<string, string> = {
  'art-blue': 'text-art-blue-600 bg-art-blue-50 border-art-blue-200',
  amber: 'text-amber-600 bg-amber-50 border-amber-200',
  emerald: 'text-emerald-600 bg-emerald-50 border-emerald-200',
};

export const WelcomeModal: React.FC<WelcomeModalProps> = ({
  userName,
  initialStep = 'welcome',
  onStart,
  onBack,
  onClose,
  onSelectMode,
  onSkip,
  saving = false,
  saveError = null,
  onRetry,
  onContinueAnyway,
}) => {
  const { t, i18n } = useTranslation();
  const isArabic = i18n.language === 'ar-SA';
  const overlayRef = useRef<HTMLDivElement>(null);
  const radioRefs = useRef<Record<SimulationMode, HTMLButtonElement | null>>({
    standard: null,
    practice: null,
    study: null,
  });
  const [selectedMode, setSelectedMode] = useState<SimulationMode | null>(null);

  useFocusTrap(true, overlayRef);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // X is disabled while saving; Escape must obey the same guard so a
      // pending completed choice cannot be overwritten by a skip.
      if (event.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, saving]);

  // Lock body scroll while the modal is open; restore on unmount.
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, []);

  // The parent owns the wizard step so a failed save can keep the learner on
  // the Learning Mode card without an internal state diverging from the app.
  const isModeStep = initialStep === 'mode';
  const currentStepIndex = isModeStep ? 2 : 1;
  const totalSteps = 2;

  const handleModeSelect = (mode: SimulationMode) => {
    if (saving) return;
    setSelectedMode(mode);
    onSelectMode(mode);
    radioRefs.current[mode]?.focus();
  };

  /** ARIA radiogroup keyboard pattern: arrows/Home/End move and select. */
  const handleRadioGroupKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (saving) return;
    const current = selectedMode ? MODES.findIndex((entry) => entry.mode === selectedMode) : -1;
    let next: number;
    switch (event.key) {
      case 'ArrowDown':
        next = current < 0 ? 0 : (current + 1) % MODES.length;
        break;
      case 'ArrowUp':
        next = current <= 0 ? MODES.length - 1 : current - 1;
        break;
      case 'ArrowRight':
        next = isArabic
          ? (current <= 0 ? MODES.length - 1 : current - 1)
          : (current < 0 ? 0 : (current + 1) % MODES.length);
        break;
      case 'ArrowLeft':
        next = isArabic
          ? (current < 0 ? 0 : (current + 1) % MODES.length)
          : (current <= 0 ? MODES.length - 1 : current - 1);
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = MODES.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    handleModeSelect(MODES[next].mode);
  };

  const handleSkip = () => {
    // The parent may wire onSkip and onClose to the same persistence path;
    // call exactly one so a skip is never saved twice.
    if (onSkip) onSkip();
    else onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 transition-opacity duration-300"
      aria-hidden="false"
    >
      {/* Scrim separates the dialog from the decorative artwork behind it. */}
      <div className="absolute inset-0 z-0 bg-deep-navy/30 dark:bg-black/50" aria-hidden="true" />
      {/* Decorative welcome background layers — artwork only, no semantics. */}
      <img
        src={WelcomeBackgroundTop}
        alt=""
        className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-[2048px] h-auto -z-10 opacity-40 dark:opacity-20 pointer-events-none"
        aria-hidden="true"
      />
      <img
        src={WelcomeBackgroundBottom}
        alt=""
        className="absolute bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[2048px] h-auto -z-10 opacity-40 dark:opacity-20 pointer-events-none"
        aria-hidden="true"
      />
      <div
        ref={overlayRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-modal-title"
        dir={isArabic ? 'rtl' : 'ltr'}
        className="relative z-10 bg-star-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-lg max-h-[calc(100dvh-2rem)] flex flex-col outline-none border border-immigo-gray-200 dark:border-gray-700 mx-auto overflow-hidden"
      >
        <header
          className="flex items-center justify-between p-6 border-b border-immigo-gray-200 dark:border-gray-700"
        >
          <div className="flex items-center gap-3">
            <img
              src={ImmigoLogo}
              alt=""
              className="w-8 h-8"
              aria-hidden="true"
            />
            <h1 id="welcome-modal-title" className="text-xl font-bold text-deep-navy dark:text-star-white font-display">
              {t('welcome.title')}
            </h1>
          </div>
          <button
            onClick={onClose}
            aria-label={t('welcome.close')}
            disabled={saving}
            className="p-2 rounded-full hover:bg-immigo-gray-100 dark:hover:bg-gray-800 transition-colors disabled:opacity-50 disabled:pointer-events-none"
          >
            <X className="w-5 h-5 text-immigo-gray-600 dark:text-gray-300" />
          </button>
        </header>

        <main className="p-6 flex-1 min-h-0 overflow-y-auto">
          {!isModeStep ? (
            <>
              <p className="text-sm font-medium text-immigo-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">
                {t('welcome.stepLabel', { current: currentStepIndex, total: totalSteps })}
              </p>
              {userName && (
                <p className="text-base text-immigo-gray-600 dark:text-gray-300 mb-6">
                  {t('welcome.personalGreeting', { name: userName })}
                </p>
              )}
              <h2 className="text-2xl font-bold text-deep-navy dark:text-star-white mb-4">
                {t('welcome.subtitle')}
              </h2>
              <div className="space-y-4">
                {[
                  {
                    title: t('welcome.benefits.speak.title'),
                    description: t('welcome.benefits.speak.description'),
                    icon: Mic,
                  },
                  {
                    title: t('welcome.benefits.feedback.title'),
                    description: t('welcome.benefits.feedback.description'),
                    icon: Zap,
                  },
                  {
                    title: t('welcome.benefits.progress.title'),
                    description: t('welcome.benefits.progress.description'),
                    icon: BookOpen,
                  },
                ].map((benefit, index) => (
                  <div
                    key={index}
                    className="flex items-start gap-3"
                  >
                    <div className="shrink-0 w-8 h-8 rounded-lg bg-art-blue-50 text-art-blue-600 dark:bg-art-blue-900/20 dark:text-art-blue-400 flex items-center justify-center">
                      <benefit.icon className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-deep-navy dark:text-star-white">{benefit.title}</h3>
                      <p className="text-xs text-immigo-gray-600 dark:text-gray-400 leading-relaxed">
                        {benefit.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-8 text-xs text-immigo-gray-400 dark:text-gray-500">
                {t('welcome.aboutTime')}
              </p>
            </>
          ) : (
            <>
              <p className="text-sm font-medium text-immigo-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">
                {t('welcome.stepLabel', { current: currentStepIndex, total: totalSteps })}
              </p>
              <h2 className="text-2xl font-bold text-deep-navy dark:text-star-white mb-2">
                {t('welcome.modes.title')}
              </h2>
              <p className="text-immigo-gray-600 dark:text-gray-400 mb-6">
                {t('welcome.modes.description')}
              </p>
              <div
                role="radiogroup"
                aria-label={t('welcome.chooseModeLabel')}
                onKeyDown={handleRadioGroupKeyDown}
                className="flex flex-col gap-3"
              >
                {MODES.map(({ mode, labelKey, descriptionKey, badgeKey, icon: ModeIcon, accent }, index) => {
                  const isSelected = selectedMode === mode;
                  const isDefault = mode === 'standard';
                  // Roving tabindex: one stop for the whole radiogroup.
                  const isTabStop = selectedMode ? isSelected : index === 0;
                  const base = 'group relative flex items-center gap-3 w-full px-4 py-4 rounded-xl border transition-all duration-200 focus:outline-none';
                  const selectedClasses =
                    'border-art-blue-500 bg-art-blue-50 dark:border-art-blue-400 dark:bg-art-blue-900/10 shadow-[0_0_0_2px_rgba(37,99,235,0.25)] dark:shadow-[0_0_0_2px_rgba(37,99,235,0.4)]';
                  const unselectedClasses =
                    'border-immigo-gray-200 bg-star-white dark:border-gray-700 dark:bg-gray-800 hover:border-immigo-gray-300 dark:hover:border-gray-500 hover:bg-immigo-gray-50 dark:hover:bg-gray-700';
                  const accentClasses = ACCENT_CLASSES[accent];
                  return (
                    <button
                      key={mode}
                      ref={(element) => { radioRefs.current[mode] = element; }}
                      role="radio"
                      aria-checked={isSelected}
                      aria-labelledby={`welcome-mode-${mode}`}
                      aria-describedby={`welcome-mode-${mode}-description`}
                      aria-disabled={saving}
                      tabIndex={isTabStop ? 0 : -1}
                      onClick={() => handleModeSelect(mode)}
                      className={`${base} ${isSelected ? selectedClasses : unselectedClasses} ${
                        isSelected ? '' : 'opacity-90'
                      } ${saving ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      <div className={`shrink-0 flex h-10 w-10 items-center justify-center rounded-lg border ${accentClasses}`}>
                        <ModeIcon className="w-5 h-5 shrink-0" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span id={`welcome-mode-${mode}`} className="font-semibold text-deep-navy dark:text-star-white group-hover:text-deep-navy dark:group-hover:text-star-white transition-colors">
                            {t(labelKey)}
                          </span>
                          {isDefault && (
                            <span className="px-1.5 py-0.5 rounded text-xs font-bold text-art-blue-600 bg-art-blue-100 dark:text-art-blue-400 dark:bg-art-blue-900/30">
                              {t(badgeKey!)}
                            </span>
                          )}
                        </div>
                        <p id={`welcome-mode-${mode}-description`} className="mt-1 text-xs text-immigo-gray-600 dark:text-gray-400 leading-relaxed line-clamp-2">
                          {t(descriptionKey)}
                        </p>
                      </div>
                      {isSelected ? (
                        <Check className="w-5 h-5 text-star-white bg-art-blue-600 rounded-full shadow-sm" aria-hidden="true" />
                      ) : (
                        <ChevronRight
                          className="w-4 h-4 text-immigo-gray-400 group-hover:text-art-blue-500 dark:group-hover:text-art-blue-400 rtl:rotate-180 transition-colors"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {saveError && (
            <div
              className="mt-6 rounded-lg border border-art-red-200 bg-art-red-50 p-4 text-art-red-700 dark:border-art-red-900/40 dark:bg-art-red-900/10 dark:text-art-red-200"
              role="alert"
            >
              <p className="text-sm font-medium">{t('welcome.saveError')}</p>
              <div className="mt-3 flex gap-2">
                {onRetry && (
                  <button
                    onClick={onRetry}
                    disabled={saving}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-art-red-300 bg-star-white text-art-red-600 text-xs font-semibold hover:bg-art-red-50 dark:border-art-red-600 dark:text-art-red-400 dark:hover:bg-art-red-900/20 disabled:opacity-50"
                  >
                    <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                    {t('welcome.retry')}
                  </button>
                )}
                {onContinueAnyway && (
                  <button
                    onClick={onContinueAnyway}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-transparent bg-art-blue-600 text-star-white text-xs font-semibold hover:bg-art-blue-700"
                  >
                    {t('welcome.continueAnyway')}
                  </button>
                )}
              </div>
            </div>
          )}

          {!saveError && saving && (
            <div role="status" aria-live="polite" className="mt-6 flex items-center gap-2 text-sm text-immigo-gray-600 dark:text-gray-400">
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>{t('welcome.saving')}</span>
            </div>
          )}
        </main>

        <footer className="p-6 border-t border-immigo-gray-200 dark:border-gray-700 flex items-center justify-between gap-3">
          {isModeStep && (
            <button
              onClick={onBack}
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-immigo-gray-300 bg-star-white text-immigo-gray-700 font-semibold text-sm hover:bg-immigo-gray-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700 disabled:opacity-50"
            >
              <ArrowLeft className="w-4 h-4 rtl:rotate-180" aria-hidden="true" />
              {t('welcome.back')}
            </button>
          )}
          {!isModeStep && (
            <button
              onClick={onStart}
              disabled={saving}
              className="flex items-center gap-2 px-5 py-2.5 bg-art-blue-600 text-star-white font-bold text-sm rounded-lg shadow-md hover:bg-art-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-art-blue-500 disabled:opacity-50 transition-transform hover:scale-[1.02]"
            >
              {t('welcome.start')}
            </button>
          )}
          {!isModeStep && (
            <button
              onClick={handleSkip}
              disabled={saving}
              aria-label={t('welcome.skip')}
              className="text-sm text-immigo-gray-600 dark:text-gray-400 hover:text-art-blue-600 dark:hover:text-art-blue-400 underline disabled:opacity-50"
            >
              {t('welcome.skip')}
            </button>
          )}
        </footer>
      </div>
    </div>
  );
};
