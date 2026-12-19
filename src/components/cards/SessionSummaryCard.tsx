import { useState } from 'react';
import { CheckCircle2, CircleDashed } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type {
  RecommendationMessageAction,
  SimulationMode,
} from '../../context/conversationContextTypes';
import type { ActivityNextOption } from '../../services/apiClient';
import type { ActivitySummaryPayload } from '../../utils/cards/cardTypes';
import { CardFrame } from './CardFrame';
import { CardActionGrid } from './CardActionGrid';
import { ReasonChips } from './ReasonChips';
import { useDirection } from '../../hooks/useDirection';

interface SessionSummaryCardProps {
  payload: ActivitySummaryPayload;
  onApply: (action: RecommendationMessageAction) => Promise<boolean>;
  onKeep: () => void;
  onFinish: () => void;
  onDismiss: () => void;
  /** Starts another mode from the shared "Choose another" menu. */
  onChooseMode: (mode: 'practice' | 'study' | 'standard') => void;
}

const OVERFLOW_OPTION_KINDS: readonly ActivityNextOption['kind'][] = [
  'next_set', 'quick_quiz', 'switch', 'bonus', 'mock', 'english',
];

/**
 * §5.8: an option is a code from the server. These translations are the only
 * place the client turns that code into prose; the size and time come from the
 * server plan, never from a client re-computation.
 */
function optionLabel(
  option: ActivityNextOption,
  mode: SimulationMode,
  t: (key: string) => string,
): string {
  switch (option.kind) {
    case 'next_set': return t('workspace.cards.setSizing.options.nextSet');
    case 'quick_quiz': return t('workspace.cards.setSizing.options.quickQuiz');
    case 'switch':
      return t(mode === 'study'
        ? 'workspace.cards.setSizing.options.switchPractice'
        : 'workspace.cards.setSizing.options.switchStudy');
    case 'bonus': return t('workspace.cards.setSizing.options.bonus');
    case 'mock': return t('workspace.cards.setSizing.options.mock');
    case 'english': return t('workspace.cards.setSizing.options.english');
    case 'finish': return t('workspace.cards.setSizing.options.finish');
    default: return option.id;
  }
}

/**
 * §5.8/§7: maps a server option kind to the existing recommendation action so
 * every next step runs through the one `applyAndStart` path.
 */
function optionAction(
  option: ActivityNextOption,
  mode: 'practice' | 'study',
  label: string,
): RecommendationMessageAction | null {
  const base = {
    kind: 'recommendation' as const,
    actionId: `summary:${option.id}`,
    snapshotId: null,
    label,
    variant: 'primary' as const,
  };
  switch (option.kind) {
    case 'next_set':
    case 'quick_quiz':
    case 'bonus':
      return { ...base, actionType: 'start_mode', params: { mode } };
    case 'switch':
      return {
        ...base,
        actionType: 'start_mode',
        params: { mode: mode === 'study' ? 'practice' : 'study' },
      };
    case 'mock':
      return { ...base, actionType: 'take_mock_interview', params: {} };
    case 'english':
      return { ...base, actionType: 'practice_english', params: {} };
    case 'finish':
    default:
      return null;
  }
}

/**
 * §3.7 (G-2/G-3) + §5.8: the Session Summary / Session ended card. Every number
 * comes from the server `activity_summary`; a missing figure omits its tile.
 * The next-step options are server codes, and "Finish for today" is always
 * reachable even when the server omitted it.
 */
export function SessionSummaryCard({
  payload,
  onApply,
  onKeep,
  onFinish,
  onDismiss,
  onChooseMode,
}: SessionSummaryCardProps): JSX.Element {
  const { t, i18n } = useTranslation('conversation');
  const direction = useDirection();
  const [choosing, setChoosing] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const hasAnswers = payload.answered > 0;
  const modeLabel = t(`workspace.right.${payload.mode}.label`);
  const title = !hasAnswers
    ? t('workspace.cards.sessionEnded')
    : payload.mode === 'study'
      ? t(payload.completed ? 'workspace.cards.sessionStudyComplete' : 'workspace.cards.sessionStudyEnded')
      : t(payload.completed ? 'workspace.cards.sessionPracticeComplete' : 'workspace.cards.sessionPracticeEnded');
  const focusLabel = payload.focusAreas.map(area => area.title).join(', ');
  const subtitle = [focusLabel || null, payload.durationMinutes !== null
    ? t('workspace.cards.durationMinutes', { count: payload.durationMinutes })
    : null].filter(Boolean).join(' · ');
  const primary = payload.recommendation ?? null;
  const segments = payload.correct + payload.partial + payload.incorrect;
  const pct = (value: number) => (segments > 0 ? `${Math.round((value / segments) * 100)}%` : '0%');
  const summaryMode: 'practice' | 'study' = payload.mode === 'study' ? 'study' : 'practice';
  const options = payload.options ?? [];
  const hasOptions = options.length > 0;
  const recommended = options.find(option => option.recommended)
    ?? options.find(option => option.kind !== 'finish')
    ?? options[0]
    ?? null;

  const comeBackTime = payload.comeBack
    ? new Intl.DateTimeFormat(i18n.language, {
      hour: 'numeric',
      minute: '2-digit',
      ...(i18n.language === 'ar-SA' ? { numberingSystem: 'latn' } : {}),
    }).format(new Date(payload.comeBack.at))
    : null;

  const finish = () => {
    setChoosing(false);
    onFinish();
  };

  // Starting the next activity replaces the summary immediately.
  const keepPracticing = () => {
    onKeep();
    onDismiss();
  };

  const chooseMode = (mode: 'practice' | 'study' | 'standard') => {
    setChoosing(false);
    onChooseMode(mode);
    onDismiss();
  };

  const applyOption = async (option: ActivityNextOption) => {
    if (applyingId) return;
    if (option.kind === 'finish') {
      finish();
      return;
    }
    const action = optionAction(option, summaryMode, optionLabel(option, summaryMode, t));
    if (!action) {
      finish();
      return;
    }
    setApplyingId(option.id);
    setError(false);
    try {
      if (await onApply(action)) {
        // §5.8: the chosen next step replaces the summary immediately.
        onDismiss();
      } else {
        setError(true);
      }
    } catch {
      setError(true);
    } finally {
      setApplyingId(null);
    }
  };

  const applyRecommendation = async () => {
    if (applyingId || !primary) return;
    setApplyingId(primary.actionId);
    setError(false);
    try {
      if (await onApply(primary)) onDismiss();
      else setError(true);
    } catch {
      setError(true);
    } finally {
      setApplyingId(null);
    }
  };

  const keepLabel = payload.mode === 'study'
    ? t('workspace.cards.keepStudying')
    : t('workspace.cards.keepPracticing');

  // §5.8: at most three option buttons fit one row. Options beyond the grid,
  // and a Finish the server placed last, stay reachable as text actions.
  const gridOptions = options.slice(0, 3);
  const overflowOptions = options.filter(option => !gridOptions.includes(option)
    && option.kind !== 'finish'
    && OVERFLOW_OPTION_KINDS.includes(option.kind));
  const finishInGrid = gridOptions.some(option => option.kind === 'finish');
  const gridActions = gridOptions.map((option) => {
    const label = optionLabel(option, summaryMode, t);
    return {
      id: option.id,
      label,
      onClick: () => { void applyOption(option); },
      variant: option.kind === 'finish'
        ? (option.recommended ? 'primary' as const : 'tertiary' as const)
        : (option.recommended ? 'primary' as const : 'secondary' as const),
      disabled: applyingId !== null,
      busy: applyingId === option.id,
    };
  });
  const legacyActions = hasAnswers && primary ? (
    <CardActionGrid
      actions={[
        {
          id: 'primary',
          label: t(primary.ctaKey ?? 'workspace.cards.continue'),
          onClick: () => { void applyRecommendation(); },
          variant: 'primary',
          disabled: applyingId !== null,
          busy: applyingId === primary.actionId,
        },
        { id: 'keep', label: keepLabel, onClick: keepPracticing, variant: 'secondary' },
        {
          id: 'choose',
          label: t('workspace.cards.chooseAnother'),
          onClick: () => setChoosing(current => !current),
          variant: 'tertiary',
        },
      ]}
    />
  ) : (
    <CardActionGrid
      actions={[
        { id: 'practice', label: t('workspace.cards.choosePractice'), onClick: () => chooseMode('practice'), variant: 'primary' },
        { id: 'study', label: t('workspace.cards.chooseStudy'), onClick: () => chooseMode('study'), variant: 'secondary' },
        { id: 'interview', label: t('workspace.cards.chooseInterview'), onClick: () => chooseMode('standard'), variant: 'secondary' },
      ]}
    />
  );

  const footer = (
    <>
      {error && (
        <p role="alert" className="text-sm text-art-red-700 dark:text-art-red-300">
          {t('workspace.cards.applyFailed')}
        </p>
      )}

      {hasOptions ? (
        <>
          {recommended && (
            <p
              data-testid="summary-recommended"
              className="text-[10.5px] font-bold uppercase tracking-wide text-art-blue-700 dark:text-art-blue-200"
            >
              {t('workspace.cards.welcomeRecommended')} · {optionLabel(recommended, summaryMode, t)}
            </p>
          )}
          <CardActionGrid actions={gridActions} />
        </>
      ) : legacyActions}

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

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {hasOptions && !choosing && (
          <button
            type="button"
            onClick={() => setChoosing(true)}
            disabled={applyingId !== null}
            className="min-h-9 text-xs font-semibold text-art-blue-700 hover:underline disabled:opacity-60 dark:text-art-blue-200"
          >
            {t('workspace.cards.chooseAnother')}
          </button>
        )}
        {hasOptions && !finishInGrid && (
          <button
            type="button"
            onClick={finish}
            disabled={applyingId !== null}
            className="min-h-9 text-xs font-semibold text-immigo-gray-600 hover:underline disabled:opacity-60 dark:text-gray-300"
          >
            {t('workspace.cards.setSizing.options.finish')}
          </button>
        )}
        {!hasOptions && (
          <button
            type="button"
            onClick={finish}
            disabled={applyingId !== null}
            className="min-h-9 text-xs font-semibold text-immigo-gray-600 hover:underline disabled:opacity-60 dark:text-gray-300"
          >
            {t('workspace.cards.finishForNow')}
          </button>
        )}
        {overflowOptions.map(option => (
          <button
            key={option.id}
            type="button"
            onClick={() => { void applyOption(option); }}
            disabled={applyingId !== null}
            className="min-h-9 text-xs font-semibold text-art-blue-700 hover:underline disabled:opacity-60 dark:text-art-blue-200"
          >
            {optionLabel(option, summaryMode, t)}
          </button>
        ))}
      </div>
    </>
  );

  return (
    <CardFrame
      id="session-summary-card"
      eyebrow={t('workspace.cards.upNextRecommended')}
      title={title}
      dir={direction}
      subtitle={subtitle || undefined}
      tone={hasAnswers ? 'resume' : 'report'}
      icon={hasAnswers ? CheckCircle2 : CircleDashed}
      dismiss={{ label: t('workspace.cards.notNow'), onDismiss }}
      footer={footer}
    >
      {payload.interrupted && (
        <p data-p="2" className="rounded-xl bg-immigo-gray-100 px-3.5 py-2.5 text-[12.5px] text-immigo-gray-700 dark:bg-gray-700 dark:text-gray-200">
          {t('workspace.cards.sessionInterrupted')}
        </p>
      )}

      {!hasAnswers ? (
        <p className="text-[13px]">{t('workspace.cards.sessionNothingAnswered')}</p>
      ) : (
        <>
          <div data-p="2" className="grid grid-cols-3 gap-2 max-sm:grid-cols-2">
            <div className="min-w-0 rounded-xl bg-immigo-gray-100 p-2.5 dark:bg-gray-700">
              <p className="text-lg font-extrabold leading-none text-deep-navy dark:text-white">{payload.answered}</p>
              <p className="mt-1 text-[11.5px] text-immigo-gray-600 dark:text-gray-300">{t('workspace.cards.sessionAnswered')}</p>
            </div>
            <div className="min-w-0 rounded-xl bg-immigo-gray-100 p-2.5 dark:bg-gray-700">
              <p className="text-lg font-extrabold leading-none text-deep-navy dark:text-white">{payload.correct}</p>
              <p className="mt-1 text-[11.5px] text-immigo-gray-600 dark:text-gray-300">{t('workspace.cards.sessionCorrect')}</p>
              <p className="mt-0.5 text-[10.5px] text-immigo-gray-500 dark:text-gray-400">{pct(payload.correct)}</p>
            </div>
            {payload.mode === 'study' && payload.questionsStudied !== null ? (
              <div className="min-w-0 rounded-xl bg-immigo-gray-100 p-2.5 dark:bg-gray-700">
                <p className="text-lg font-extrabold leading-none text-deep-navy dark:text-white">{payload.questionsStudied}</p>
                <p className="mt-1 text-[11.5px] text-immigo-gray-600 dark:text-gray-300">{t('workspace.cards.sessionQuestionsStudied')}</p>
                {payload.position && (
                  <p className="mt-0.5 text-[10.5px] text-immigo-gray-500 dark:text-gray-400">
                    {payload.position.index} / {payload.position.total}
                  </p>
                )}
              </div>
            ) : payload.firstTry ? (
              <div className="min-w-0 rounded-xl bg-immigo-gray-100 p-2.5 dark:bg-gray-700">
                <p className="text-lg font-extrabold leading-none text-deep-navy dark:text-white">{payload.firstTry.clean}</p>
                <p className="mt-1 text-[11.5px] text-immigo-gray-600 dark:text-gray-300">{t('workspace.cards.sessionFirstTry')}</p>
                {payload.firstTry.eligible < 30 && (
                  <p className="mt-0.5 text-[10.5px] text-immigo-gray-500 dark:text-gray-400">
                    {t('workspace.cards.sessionEarlyEstimate', { count: payload.firstTry.eligible })}
                  </p>
                )}
              </div>
            ) : null}
          </div>

          <div data-p="2">
            <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-md bg-immigo-gray-200 dark:bg-gray-600" aria-hidden="true">
              <i className="block h-full bg-status-strong" style={{ width: pct(payload.correct) }} />
              <i className="block h-full bg-status-learning" style={{ width: pct(payload.partial) }} />
              <i className="block h-full bg-status-review" style={{ width: pct(payload.incorrect) }} />
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-immigo-gray-600 dark:text-gray-300">
              <span><span className="me-1 inline-block h-2.5 w-2.5 rounded-sm bg-status-strong" aria-hidden="true" />{payload.correct} {t('workspace.cards.legendCorrect').toLowerCase()}</span>
              <span><span className="me-1 inline-block h-2.5 w-2.5 rounded-sm bg-status-learning" aria-hidden="true" />{payload.partial} {t('workspace.cards.legendPartial').toLowerCase()}</span>
              <span><span className="me-1 inline-block h-2.5 w-2.5 rounded-sm bg-status-review" aria-hidden="true" />{payload.incorrect} {t('workspace.cards.legendIncorrect').toLowerCase()}</span>
            </div>
          </div>

          {(focusLabel || payload.dueCount !== null) && (
            <p data-p="3" className="text-[12.5px] leading-snug text-immigo-gray-600 dark:text-gray-300">
              {focusLabel && <><span>{t('workspace.cards.sessionFocusAreas') ?? 'Focus areas:'} </span><b className="text-immigo-gray-700 dark:text-gray-100">{focusLabel}</b></>}
              {payload.dueCount !== null && payload.dueCount > 0 && (
                <span>{focusLabel ? ' · ' : ''}{t('workspace.cards.sessionDueReviews', { count: payload.dueCount })}</span>
              )}
            </p>
          )}
        </>
      )}

      {payload.todayProgress && (
        <p data-p="2" data-testid="summary-today-progress" className="text-[12.5px] font-semibold text-immigo-gray-700 dark:text-gray-200">
          {t('workspace.cards.setSizing.todayProgress', {
            answered: payload.todayProgress.answeredToday,
            budget: payload.todayProgress.budget,
          })}
        </p>
      )}

      {payload.setPlan && (
        <p data-p="2" data-testid="summary-set-plan" className="text-[12.5px] text-immigo-gray-600 dark:text-gray-300">
          {t('workspace.cards.setSizing.nextSetLine', {
            count: payload.setPlan.size,
            minutes: payload.setPlan.estMinutes,
          })}
        </p>
      )}

      {payload.comeBack && payload.comeBack.count > 0 && comeBackTime && (
        <p
          data-p="2"
          data-testid="summary-come-back"
          className="rounded-xl bg-immigo-gray-100 px-3.5 py-2 text-[12.5px] text-immigo-gray-700 dark:bg-gray-700 dark:text-gray-200"
        >
          {t('workspace.cards.setSizing.comeBack', {
            count: payload.comeBack.count,
            time: comeBackTime,
          })}
        </p>
      )}
      {payload.tomorrow && (payload.tomorrow.due > 0 || payload.tomorrow.newItems > 0) && (
        <p
          data-p="2"
          data-testid="summary-tomorrow"
          className="rounded-xl bg-immigo-gray-100 px-3.5 py-2 text-[12.5px] text-immigo-gray-700 dark:bg-gray-700 dark:text-gray-200"
        >
          {t('workspace.cards.setSizing.options.tomorrow', {
            due: payload.tomorrow.due,
            newItems: payload.tomorrow.newItems,
          })}
        </p>
      )}

      {primary?.reasons && primary.reasons.length > 0 && !hasOptions && (
        <ReasonChips reasons={primary.reasons} />
      )}
      <span className="sr-only">{modeLabel}</span>
    </CardFrame>
  );
}
