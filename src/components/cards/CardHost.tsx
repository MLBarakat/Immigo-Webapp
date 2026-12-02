import type { ResolvedCards } from '../../utils/cards/cardTypes';
import type { RecommendationMessageAction } from '../../context/conversationContextTypes';
import { DailyBriefCard } from './DailyBriefCard';
import { ResumeInterviewCard } from './ResumeInterviewCard';

interface CardHostProps {
  cards: ResolvedCards;
  accountDate: string;
  onApplyRecommendation: (action: RecommendationMessageAction) => Promise<boolean>;
  onStartStandard: () => Promise<boolean>;
  onResumeInterview: () => Promise<boolean>;
  onStartNewInterview: () => Promise<boolean>;
  onRetryResumeLookup: () => void;
  onDismissDailyBrief: () => void;
  onDismissResume: () => void;
}

export function CardHost(props: CardHostProps): JSX.Element | null {
  const { cards } = props;
  if (!cards.banner) return null;

  switch (cards.banner.type) {
    case 'daily_brief':
      return (
        <DailyBriefCard
          payload={cards.banner.payload}
          accountDate={props.accountDate}
          onApply={props.onApplyRecommendation}
          onStartStandard={props.onStartStandard}
          onDismiss={props.onDismissDailyBrief}
        />
      );
    case 'resume_interview':
      return (
        <ResumeInterviewCard
          payload={cards.banner.payload}
          onResume={props.onResumeInterview}
          onStartNew={props.onStartNewInterview}
          onRetry={props.onRetryResumeLookup}
          onDismiss={props.onDismissResume}
        />
      );
    case 'interview_report':
      return null;
  }
}
