import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CardHost } from '../CardHost';
import type { DailyBriefPayload, ResumePayload } from '../../../utils/cards/cardTypes';
import type { InterviewReportView } from '../../../hooks/useInterviewReport';

type CardHostProps = ComponentProps<typeof CardHost>;

afterEach(() => {
  cleanup();
});

const action = {
  kind: 'recommendation' as const,
  actionId: 'start_mode:practice',
  actionType: 'start_mode',
  params: { mode: 'practice' },
  titleKey: 'recommendation.action.start_mode.practice.title',
  ctaKey: 'recommendation.action.start_mode.cta',
  reasons: [],
  snapshotId: 'snapshot-1',
  label: 'Continue',
  variant: 'primary' as const,
};

const brief: DailyBriefPayload = {
  snapshotId: 'snapshot-1',
  engineMode: 'on',
  actions: [action],
  coachNote: '<b>Plain text coach note</b>',
  degraded: false,
};

const resume: ResumePayload = {
  exam: {
    id: 'exam-1',
    test_version: '2020',
    current_index: 3,
    question_ids: ['q1', 'q2', 'q3', 'q4'],
    correct_count: 2,
    incorrect_count: 1,
    include_english_simulation: false,
    english_stage: 'none',
  },
  answered: 3,
  remaining: 1,
};

const report: InterviewReportView = {
  review: null,
  decision: null,
  proceeded: false,
  showNextStep: true,
  isLoading: false,
  error: null,
  decisionSaving: false,
  decisionError: null,
};

function hostProps(overrides: Partial<CardHostProps> = {}): CardHostProps {
  return {
    direction: 'ltr',
    compactBanner: false,
    cards: {
      banner: { type: 'daily_brief', id: 'daily_brief:user-1:2026-11-29', payload: brief },
      sheet: null,
    },
    accountDate: '2026-11-29',
    onApplyRecommendation: vi.fn().mockResolvedValue(true),
    onStartStandard: vi.fn().mockResolvedValue(true),
    onResumeInterview: vi.fn().mockResolvedValue(true),
    onStartNewInterview: vi.fn().mockResolvedValue(true),
    onRetryResumeLookup: vi.fn(),
    onDismissDailyBrief: vi.fn(),
    onDismissResume: vi.fn(),
    report,
    onCloseReport: vi.fn(),
    onSaveReportDecision: vi.fn().mockResolvedValue(null),
    onContinueReportDecision: vi.fn().mockResolvedValue(false),
    onRetryReport: vi.fn(),
    ...overrides,
  };
}

describe('CardHost', () => {
  it('renders the Daily Brief as an accessible region and keeps the coach note as text', () => {
    render(<CardHost {...hostProps()} />);

    expect(screen.getByRole('region', { name: 'Practice' })).toBeDefined();
    expect(screen.getByText('<b>Plain text coach note</b>')).toBeDefined();
    expect(screen.queryByText('Plain text coach note')).toBeNull();
    expect(screen.getByRole('button', { name: 'Start' })).toBeDefined();
  });

  it('prevents duplicate actions while the first action is pending and reports failure', async () => {
    let resolveAction!: (applied: boolean) => void;
    const onApplyRecommendation = vi.fn(() => new Promise<boolean>((resolve) => {
      resolveAction = resolve;
    }));
    render(<CardHost {...hostProps({ onApplyRecommendation })} />);

    const button = screen.getByRole('button', { name: 'Start' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(onApplyRecommendation).toHaveBeenCalledTimes(1);
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(button.querySelector('[aria-hidden="true"]')).not.toBeNull();

    resolveAction(false);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain("couldn't start"));
  });

  it('requires explicit confirmation before replacing an unfinished interview', async () => {
    const onStartNewInterview = vi.fn().mockResolvedValue(true);
    render(<CardHost {...hostProps({
      cards: {
        banner: { type: 'resume_interview', id: 'resume:exam-1', payload: resume },
        sheet: null,
      },
      onStartNewInterview,
    })} />);

    fireEvent.click(screen.getByRole('button', { name: 'Start new' }));
    expect(onStartNewInterview).not.toHaveBeenCalled();
    expect(screen.getByText(/closes the unfinished interview without a report/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Start new' }));
    await waitFor(() => expect(onStartNewInterview).toHaveBeenCalledOnce());
  });

  it('resumes an unfinished interview through the supplied callback', async () => {
    const onResumeInterview = vi.fn().mockResolvedValue(true);
    const onStartNewInterview = vi.fn().mockResolvedValue(true);
    render(<CardHost {...hostProps({
      cards: {
        banner: { type: 'resume_interview', id: 'resume:exam-1', payload: resume },
        sheet: null,
      },
      onResumeInterview,
      onStartNewInterview,
    })} />);

    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    await waitFor(() => expect(onResumeInterview).toHaveBeenCalledOnce());
    expect(onStartNewInterview).not.toHaveBeenCalled();
    expect(screen.getByText('Reading & writing practice: not included.')).toBeDefined();
  });

  it('states when reading and writing practice follows civics', () => {
    render(<CardHost {...hostProps({
      cards: {
        banner: {
          type: 'resume_interview',
          id: 'resume:exam-english',
          payload: { ...resume, exam: { ...resume.exam, include_english_simulation: true } },
        },
        sheet: null,
      },
    })} />);

    expect(screen.getByText('Reading & writing practice: included, after civics.')).toBeDefined();
  });

  it('renders only retry for a failed unfinished-interview lookup', () => {
    const props = hostProps({
      cards: {
        banner: {
          type: 'resume_interview',
          id: 'resume:user-1:2026-11-29:error',
          payload: { kind: 'error' },
        },
        sheet: null,
      },
    });
    render(<CardHost {...props} />);

    expect(screen.getByRole('alert').textContent).toContain("couldn't check");
    expect(screen.getByRole('button', { name: 'Try again' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Resume' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Start new' })).toBeNull();
  });

  it('renders the Interview Report in the sheet slot and closes without saving a decision', () => {
    const onCloseReport = vi.fn();
    render(<CardHost {...hostProps({
      cards: {
        banner: null,
        sheet: {
          type: 'interview_report',
          id: 'report:exam-1',
          payload: { examId: 'exam-1' },
        },
      },
      onCloseReport,
    })} />);

    expect(screen.getByTestId('interview-report-card')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Close report' }));

    expect(onCloseReport).toHaveBeenCalledWith('exam-1');
  });
});
