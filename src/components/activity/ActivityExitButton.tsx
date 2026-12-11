import { CircleStop } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { SimulationMode } from '../../context/conversationContextTypes';

interface ActivityExitButtonProps {
  mode: SimulationMode;
  disabled?: boolean;
  onExit: () => void;
  buttonRef?: React.RefObject<HTMLButtonElement>;
}

const LABEL_KEYS: Record<SimulationMode, string> = {
  standard: 'workspace.activity.exitInterview',
  practice: 'workspace.activity.exitPractice',
  study: 'workspace.activity.exitStudy',
};

/**
 * PR-2 §3.1 (F-1, D-1, D-6): the red stop icon at the inline start of the
 * message input. 44×44 hit area; the accessible name and the tooltip both name
 * the mode-specific exit. Visible only while the activity is active; the
 * composer owns that visibility.
 */
export function ActivityExitButton({
  mode,
  disabled = false,
  onExit,
  buttonRef,
}: ActivityExitButtonProps): JSX.Element {
  const { t } = useTranslation('conversation');
  const label = t(LABEL_KEYS[mode]);
  return (
    <button
      ref={buttonRef}
      type="button"
      data-testid="activity-exit-button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onExit}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-status-review hover:bg-art-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-art-blue-500 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-art-red-900/20"
    >
      <CircleStop aria-hidden="true" size={22} strokeWidth={2.4} />
    </button>
  );
}
