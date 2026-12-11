import { Lock } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export type EndedComposerSituation =
  | 'interviewPaused'
  | 'interviewEnded'
  | 'interviewCompleted'
  | 'practiceEnded'
  | 'studyEnded'
  | 'chooseStart';

const SITUATION_KEYS: Record<EndedComposerSituation, string> = {
  interviewPaused: 'workspace.activity.endedInterviewPaused',
  interviewEnded: 'workspace.activity.endedInterview',
  interviewCompleted: 'workspace.activity.endedInterviewReport',
  practiceEnded: 'workspace.activity.endedPractice',
  studyEnded: 'workspace.activity.endedStudy',
  chooseStart: 'workspace.activity.endedChooseStart',
};

/**
 * PR-2 §3.2 (F-3): once an activity is ended, the text area, mic, send and stop
 * icon are replaced by this locked, non-interactive line. The transcript stays
 * visible and read-only; the next step is chosen on the card.
 */
export function EndedComposer({ situation }: { situation: EndedComposerSituation }): JSX.Element {
  const { t } = useTranslation('conversation');
  return (
    <div
      data-testid="ended-composer"
      data-situation={situation}
      className="flex items-center gap-2.5 rounded-xl border border-dashed border-immigo-gray-200 bg-immigo-gray-100 px-3.5 py-3 text-[13px] text-immigo-gray-600 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-300"
    >
      <Lock aria-hidden="true" size={18} className="shrink-0" />
      <span>{t(SITUATION_KEYS[situation])}</span>
    </div>
  );
}
