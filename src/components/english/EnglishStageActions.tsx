import { Mic, MicOff, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export type EnglishStageAction =
  | { kind: 'startVoice'; section: 'reading' }
  | { kind: 'switchToTyping'; section: 'writing' }
  | { kind: 'skip'; section: 'reading' | 'writing' };

export interface EnglishStageActionsProps {
  section: 'reading' | 'writing';
  inputMethod: 'text' | 'voice';
  micAvailable: boolean;
  /** PR-2: English-stage actions are closed outside an active activity. */
  disabled?: boolean;
  onAction: (action: {
    kind: 'english';
    section: 'reading' | 'writing';
    action: 'startVoice' | 'switchToTyping' | 'skip';
    label: string;
    variant?: 'primary' | 'secondary';
  }) => void;
}

export function EnglishStageActions({
  section,
  inputMethod,
  micAvailable,
  disabled = false,
  onAction,
}: EnglishStageActionsProps): JSX.Element | null {
  const { t } = useTranslation('conversation');

  const isReading = section === 'reading';

  // Reading requires voice; writing requires text. Show the mismatch action
  // (start voice for reading / switch to typing for writing) and, when the
  // microphone cannot be used during reading, a skip option that never counts
  // as an incorrect answer.
  const showStartVoice = isReading && inputMethod === 'text';
  const showSwitchToTyping = !isReading && inputMethod === 'voice';
  const showSkip = isReading && !micAvailable;

  const buttons: Array<{
    action: {
      kind: 'english';
      section: 'reading' | 'writing';
      action: 'startVoice' | 'switchToTyping' | 'skip';
      label: string;
      variant?: 'primary' | 'secondary';
    };
    icon: JSX.Element;
    variant: 'primary' | 'secondary';
  }> = [];

  if (showStartVoice) {
    buttons.push({
      action: {
        kind: 'english',
        section: 'reading',
        action: 'startVoice',
        label: t('workspace.cards.englishStage.startVoice'),
        variant: 'primary',
      },
      icon: <Mic className="w-4 h-4" />,
      variant: 'primary',
    });
  }
  if (showSwitchToTyping) {
    buttons.push({
      action: {
        kind: 'english',
        section: 'writing',
        action: 'switchToTyping',
        label: t('workspace.cards.englishStage.switchToTyping'),
        variant: 'secondary',
      },
      icon: <MicOff className="w-4 h-4" />,
      variant: 'secondary',
    });
  }
  if (showSkip) {
    buttons.push({
      action: {
        kind: 'english',
        section: 'reading',
        action: 'skip',
        label: t('workspace.cards.englishStage.skipReading'),
        variant: 'secondary',
      },
      icon: <X className="w-4 h-4" />,
      variant: 'secondary',
    });
  }

  return (
    <div className="mt-2 space-y-2">
      <p className="text-sm text-immigo-gray-600 dark:text-gray-300">
        {t(`workspace.cards.englishStage.instruction${isReading ? 'Reading' : 'Writing'}`)}
      </p>
      {buttons.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
          {buttons.map((button) => (
            <button
              key={`${button.action.kind}-${button.action.section}`}
              type="button"
              disabled={disabled}
              onClick={() => onAction(button.action)}
              className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                button.variant === 'primary'
                  ? 'bg-art-blue-600 text-white hover:bg-art-blue-700 dark:hover:bg-art-blue-700'
                  : 'border border-immigo-gray-300 text-deep-navy hover:bg-immigo-gray-50 dark:border-gray-600 dark:text-white dark:hover:bg-gray-700'
              }`}
            >
              {button.icon}
              {button.action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
