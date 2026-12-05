import type { ResolvedCards } from '../../utils/cards/cardTypes';
import type { RecommendationMessageAction } from '../../context/conversationContextTypes';
import type { InterviewReportView } from '../../hooks/useInterviewReport';
import type { MockExamReviewDecision, MockExamReviewDecisionChoice } from '../../services/apiClient';
import type { DailyBriefReportSnapshot } from '../../utils/cards/cardTypes';
import { DailyBriefCard } from './DailyBriefCard';
import { ResumeInterviewCard } from './ResumeInterviewCard';
import { InterviewReportCard } from './InterviewReportCard';
import { useDirection } from '../../hooks/useDirection';

interface CardHostProps {
  cards: ResolvedCards;
  direction: 'ltr' | 'rtl';
  compactBanner: boolean;
  accountDate: string;
  onApplyRecommendation: (action: RecommendationMessageAction) => Promise<boolean>;
  onStartStandard: () => Promise<boolean>;
  onResumeInterview: () => Promise<boolean>;
  onStartNewInterview: () => Promise<boolean>;
  onRetryResumeLookup: () => void;
  onDismissDailyBrief: () => void;
  onDismissResume: () => void;
  conversationLength?: number;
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
      <div dir={direction} data-testid="card-host" className="h-full">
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
  if (!cards.banner) return null;

  switch (cards.banner.type) {
    case 'daily_brief':
      return (
        <div dir={direction} data-testid="card-host" className="h-full">
        <DailyBriefCard
          payload={cards.banner.payload}
          accountDate={props.accountDate}
          onApply={props.onApplyRecommendation}
          onStartStandard={props.onStartStandard}
          onDismiss={props.onDismissDailyBrief}
          compact={props.compactBanner}
          conversationLength={props.conversationLength ?? 0}
          onOpenReport={props.onOpenReport}
        />
        </div>
      );
    case 'resume_interview':
      return (
        <div dir={direction} data-testid="card-host" className="h-full">
        <ResumeInterviewCard
          payload={cards.banner.payload}
          onResume={props.onResumeInterview}
          onStartNew={props.onStartNewInterview}
          onRetry={props.onRetryResumeLookup}
          onDismiss={props.onDismissResume}
          compact={props.compactBanner}
        />
        </div>
      );
    case 'interview_report':
      return null;
  }
}
