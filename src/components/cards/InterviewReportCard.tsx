import { useEffect, useRef } from 'react';
import { analytics } from '../../analytics';
import {
  InterviewReportContent,
  type InterviewReportContentProps,
} from './report/InterviewReportContent';

type InterviewReportCardProps = Omit<
  InterviewReportContentProps,
  'onCardAction' | 'onCardError' | 'onQuestionExpand'
>;

export function InterviewReportCard({
  ...reportProps
}: InterviewReportCardProps): JSX.Element {
  const reportedShownRef = useRef(false);

  useEffect(() => {
    if (reportedShownRef.current) return;
    reportedShownRef.current = true;
    analytics.track('card_shown', { card_type: 'interview_report', slot: 'sheet' });
  }, []);

  useEffect(() => {
    if (reportProps.error) {
      analytics.track('card_error', { card_type: 'interview_report', stage: 'load' });
    } else if (reportProps.decisionError) {
      analytics.track('card_error', { card_type: 'interview_report', stage: 'save' });
    }
  }, [reportProps.decisionError, reportProps.error]);

  return (
    <InterviewReportContent
      {...reportProps}
      onContinueDecision={decision => {
        analytics.track('card_action', {
          card_type: 'interview_report',
          action: `continue_${decision.choice}`,
        });
        return reportProps.onContinueDecision(decision);
      }}
      onRetry={() => {
        analytics.track('card_action', { card_type: 'interview_report', action: 'retry' });
        reportProps.onRetry();
      }}
      onCardAction={action => analytics.track('card_action', {
        card_type: 'interview_report',
        action,
      })}
      onCardError={stage => analytics.track('card_error', {
        card_type: 'interview_report',
        stage,
      })}
      onQuestionExpand={() => analytics.track('card_action', {
        card_type: 'interview_report',
        action: 'expand_questions',
      })}
    />
  );
}
