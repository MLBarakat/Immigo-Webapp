import { useState } from 'react';
import { CircleDashed } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { RecommendationMessageAction } from '../../context/conversationContextTypes';
import type { InterviewNotStartedPayload } from '../../utils/cards/cardTypes';
import { CardFrame } from './CardFrame';
import { CardActionGrid } from './CardActionGrid';
import type { CardAction } from './CardActionGrid';
import { ReasonChips } from './ReasonChips';
import { useDirection } from '../../hooks/useDirection';

interface InterviewNotStartedCardProps {
  payload: InterviewNotStartedPayload;
  onApply: (action: RecommendationMessageAction) => Promise<boolean>;
  onStartInterview: () => void | boolean | Promise<boolean | void>;
  onChooseMode: (mode: 'practice' | 'study' | 'standard') => void;
  onFinishForNow: () => void;
  onDismiss: () => void;
}

/**
 * §3.6 (G-1): shown only after Exit Interview with zero answers. Tiles carry
 * server numbers; a missing figure reads "Not measured yet".
 */
export function InterviewNotStartedCard({
  payload,
  onApply,
  onStartInterview,
  onChooseMode,
  onFinishForNow,
  onDismiss,
}: InterviewNotStartedCardProps): JSX.Element {
  const { t } = useTranslation('conversation');
  const direction = useDirection();
  const [choosing, setChoosing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState(false);
  const primary = payload.primary;

  const apply = async (action: RecommendationMessageAction) => {
    if (applying) return;
    setApplying(true);
    setError(false);
    try {
      if (!(await onApply(action))) setError(true);
      else onDismiss();
    } catch {
      setError(true);
    } finally {
      setApplying(false);
    }
  };

  const startInterview = async () => {
    if (applying) return;
    setApplying(true);
    setError(false);
    try {
      const accepted = await onStartInterview();
      if (accepted === false) setError(true);
      else onDismiss();
    } catch {
      setError(true);
    } finally {
      setApplying(false);
    }
  };

  const chooseMode = (mode: 'practice' | 'study' | 'standard') => {
    setChoosing(false);
    onChooseMode(mode);
    onDismiss();
  };

  const notMeasured = t('workspace.cards.notMeasured');
  const actions: CardAction[] = [];
  if (primary) {
    actions.push({
      id: 'primary',
      label: t(primary.ctaKey ?? 'workspace.cards.continue'),
      onClick: () => { void apply(primary); },
      variant: 'primary' as const,
      disabled: applying,
      busy: applying,
    });
  }
  actions.push({
    id: 'interview',
    label: t('workspace.cards.startInterview'),
    onClick: () => { void startInterview(); },
    variant: primary ? ('secondary' as const) : ('primary' as const),
    disabled: applying,
    busy: applying,
  });
  actions.push({
    id: 'choose',
    label: t('workspace.cards.chooseAnother'),
    onClick: () => setChoosing(current => !current),
    variant: 'tertiary' as const,
  });
  actions.push({
    id: 'finish',
    label: t('workspace.cards.finishForNow'),
    onClick: onFinishForNow,
    variant: 'tertiary' as const,
  });

  return (
    <CardFrame
      id="interview-not-started-card"
      eyebrow={t('workspace.cards.resumeEyebrow')}
      title={t('workspace.cards.notStartedTitle')}
      dir={direction}
      tone="report"
      icon={CircleDashed}
      dismiss={{ label: t('workspace.cards.notNow'), onDismiss }}
      footer={(
        <>
          {error && (
            <p role="alert" className="text-sm text-art-red-700 dark:text-art-red-300">
              {t('workspace.cards.applyFailed')}
            </p>
          )}
          {choosing && (
            <CardActionGrid
              singleColumn
              actions={[
                { label: t('workspace.cards.choosePractice'), onClick: () => chooseMode('practice'), variant: 'secondary' },
                { label: t('workspace.cards.chooseStudy'), onClick: () => chooseMode('study'), variant: 'secondary' },
                { label: t('workspace.cards.chooseInterview'), onClick: () => chooseMode('standard'), variant: 'secondary' },
              ]}
            />
          )}
          <CardActionGrid actions={actions} />
        </>
      )}
    >
      <p className="text-xs text-immigo-gray-500 dark:text-gray-400">{t('workspace.cards.notStartedSubtitle')}</p>

      <div className="grid grid-cols-3 gap-2 max-sm:grid-cols-2">
        <div className="min-w-0 rounded-xl bg-immigo-gray-100 p-2.5 dark:bg-gray-700">
          <p className="text-lg font-extrabold leading-none text-deep-navy dark:text-white">
            {payload.simulationsThisWeek ?? notMeasured}
          </p>
          <p className="mt-1 text-[11.5px] text-immigo-gray-600 dark:text-gray-300">{t('workspace.cards.simulationsThisWeek')}</p>
        </div>
        <div className="min-w-0 rounded-xl bg-immigo-gray-100 p-2.5 dark:bg-gray-700">
          <p className="text-lg font-extrabold leading-none text-deep-navy dark:text-white">
            {payload.passedThisWeek !== null && payload.simulationsThisWeek !== null
              ? t('workspace.cards.passedThisWeek', { passed: payload.passedThisWeek, total: payload.simulationsThisWeek })
              : notMeasured}
          </p>
          <p className="mt-1 text-[11.5px] text-immigo-gray-600 dark:text-gray-300">{t('workspace.cards.briefPassed')}</p>
        </div>
        <div className="min-w-0 rounded-xl bg-immigo-gray-100 p-2.5 dark:bg-gray-700">
          <p className="text-lg font-extrabold leading-none text-deep-navy dark:text-white">
            {payload.weeklyAnswered !== null && payload.weeklyTarget !== null
              ? `${payload.weeklyAnswered} / ${payload.weeklyTarget}`
              : notMeasured}
          </p>
          <p className="mt-1 text-[11.5px] text-immigo-gray-600 dark:text-gray-300">{t('workspace.cards.weeklyGoal')}</p>
        </div>
      </div>

      {primary && (
        <section className="rounded-xl bg-art-blue-50 p-3 dark:bg-art-blue-900/20">
          <p className="text-[10.5px] font-bold uppercase tracking-wide text-art-blue-700 dark:text-art-blue-200">
            {t('workspace.cards.upNextRecommended')}
          </p>
          <p className="mt-1 text-[15px] font-bold text-deep-navy dark:text-gray-100">
            {t(primary.titleKey ?? 'workspace.cards.dailyTitle')}
          </p>
          {primary.reasons && <ReasonChips reasons={primary.reasons} />}
        </section>
      )}

    </CardFrame>
  );
}
