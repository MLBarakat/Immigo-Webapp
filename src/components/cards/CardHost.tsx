import type { ResolvedCards } from '../../utils/cards/cardTypes';
import type { RecommendationMessageAction } from '../../context/conversationContextTypes';
import type { InterviewReportView } from '../../hooks/useInterviewReport';
import type { MockExamReviewDecision, MockExamReviewDecisionChoice } from '../../services/apiClient';
import { DailyBriefCard } from './DailyBriefCard';
import { ResumeInterviewCard } from './ResumeInterviewCard';
import { InterviewReportCard } from './InterviewReportCard';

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
  if (cards.sheet?.type === 'interview_report') {
    const examId = cards.sheet.payload.examId;
    return (
      <InterviewReportCard
        examId={examId}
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
    );
  }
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
