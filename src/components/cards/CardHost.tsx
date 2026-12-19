import type { ResolvedCards } from '../../utils/cards/cardTypes';
import type { RecommendationMessageAction } from '../../context/conversationContextTypes';
import type { InterviewReportView } from '../../hooks/useInterviewReport';
import type { MockExamReviewDecision, MockExamReviewDecisionChoice } from '../../services/apiClient';
import type { DailyBriefReportSnapshot } from '../../utils/cards/cardTypes';
import { DailyBriefCard } from './DailyBriefCard';
import { ResumeInterviewCard } from './ResumeInterviewCard';
import { InterviewReportCard } from './InterviewReportCard';
import { SessionSummaryCard } from './SessionSummaryCard';
import { ActivityInProgressBanner } from './ActivityInProgressBanner';
import { WelcomeBackCard } from './WelcomeBackCard';
import { InterviewNotStartedCard } from './InterviewNotStartedCard';
import { useDirection } from '../../hooks/useDirection';
import type { SimulationMode } from '../../context/conversationContextTypes';

interface CardHostProps {
  cards: ResolvedCards;
  direction: 'ltr' | 'rtl';
  accountDate: string;
  onApplyRecommendation: (action: RecommendationMessageAction) => Promise<boolean>;
  onStartStandard: () => Promise<boolean>;
  onResumeInterview: () => Promise<boolean>;
  onStartNewInterview: () => Promise<boolean>;
  onWarmUpInterview?: (action: RecommendationMessageAction) => Promise<boolean>;
  onRetryResumeLookup: () => void;
  onDismissCard?: (cardId: string) => void;
  onContinueActivity?: () => void;
  onEndActivity?: () => void;
  onStartMode?: (mode: SimulationMode) => void;
  onStartInterview?: () => void | boolean | Promise<boolean | void>;
  onFinishForNow?: () => void;
  onOpenTodayReport?: () => void;
  onDismissDailyBrief: () => void;
  onDismissResume: () => void;
  onOpenReport?: (report: DailyBriefReportSnapshot) => void;
  report: InterviewReportView;
  onCloseReport: (examId: string) => void;
  onSaveReportDecision: (
    examId: string,
    choice: MockExamReviewDecisionChoice,
    note: string | null,
  ) => Promise<MockExamReviewDecision | null>;
  onContinueReportDecision: (
    examId: string,
    decision: MockExamReviewDecision,
  ) => Promise<boolean>;
  onRetryReport: (examId: string) => void;
}

export function CardHost(props: CardHostProps): JSX.Element | null {
  const { cards } = props;
  const currentDirection = useDirection();
  const direction = props.direction ?? currentDirection;
  if (cards.sheet?.type === 'interview_report') {
    const examId = cards.sheet.payload.examId;
    return (
      <div dir={direction} data-testid="card-host" className="flex h-full min-h-0 w-full flex-col">
      <InterviewReportCard
        examId={examId}
        direction={direction}
        onClose={() => props.onCloseReport(examId)}
        isLoading={props.report.isLoading}
        review={props.report.review}
        error={props.report.error}
        decision={props.report.decision}
        showNextStep={props.report.showNextStep}
        decisionSaving={props.report.decisionSaving}
        decisionError={props.report.decisionError}
        onSaveDecision={(choice, note) => props.onSaveReportDecision(examId, choice, note)}
        onContinueDecision={decision => props.onContinueReportDecision(examId, decision)}
        onRetry={() => props.onRetryReport(examId)}
      />
      </div>
    );
  }
  const banner = cards.banner;
  if (!banner) return null;

  switch (banner.type) {
    case 'daily_brief':
      return (
        <div dir={direction} data-testid="card-host" className="flex h-full min-h-0 w-full flex-col">
        <DailyBriefCard
          payload={banner.payload}
          accountDate={props.accountDate}
          onApply={props.onApplyRecommendation}
          onStartStandard={props.onStartStandard}
          onDismiss={props.onDismissDailyBrief}
          onOpenReport={props.onOpenReport}
        />
        </div>
      );
    case 'resume_interview':
      return (
        <div dir={direction} data-testid="card-host" className="flex min-h-0 w-full flex-col">
        <ResumeInterviewCard
          payload={banner.payload}
          onResume={props.onResumeInterview}
          onStartNew={props.onStartNewInterview}
          onWarmUp={props.onWarmUpInterview}
          onRetry={props.onRetryResumeLookup}
          onDismiss={props.onDismissResume}
        />
        </div>
      );
    case 'session_summary':
      return (
        <div dir={direction} data-testid="card-host" className="flex min-h-0 w-full flex-col">
          <SessionSummaryCard
            payload={banner.payload}
            onApply={props.onApplyRecommendation}
            onKeep={() => props.onStartMode?.(banner.payload.mode)}
            onFinish={() => props.onFinishForNow?.()}
            onDismiss={() => props.onDismissCard?.(banner.id)}
            onChooseMode={mode => props.onStartMode?.(mode)}
          />
        </div>
      );
    case 'activity_in_progress':
      return (
        <div dir={direction} data-testid="card-host" className="flex min-h-0 w-full flex-col">
          <ActivityInProgressBanner
            payload={banner.payload}
            onContinue={() => props.onContinueActivity?.()}
            onEnd={() => props.onEndActivity?.()}
          />
        </div>
      );
    case 'welcome_back':
      return (
        <div dir={direction} data-testid="card-host" className="flex min-h-0 w-full flex-col">
          <WelcomeBackCard
            payload={banner.payload}
            accountDate={props.accountDate}
            onApply={props.onApplyRecommendation}
            onChooseMode={mode => props.onStartMode?.(mode)}
            onOpenTodayReport={() => props.onOpenTodayReport?.()}
            onDismiss={() => props.onDismissCard?.(banner.id)}
          />
        </div>
      );
    case 'interview_not_started':
      return (
        <div dir={direction} data-testid="card-host" className="flex min-h-0 w-full flex-col">
          <InterviewNotStartedCard
            payload={banner.payload}
            onApply={props.onApplyRecommendation}
            onStartInterview={() => props.onStartInterview?.()}
            onChooseMode={mode => props.onStartMode?.(mode)}
            onFinishForNow={() => props.onFinishForNow?.()}
            onDismiss={() => props.onDismissCard?.(banner.id)}
          />
        </div>
      );
    case 'interview_report':
      return null;
  }
}
