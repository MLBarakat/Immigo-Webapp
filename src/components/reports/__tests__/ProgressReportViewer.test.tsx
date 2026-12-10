import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { analytics } from '../../../analytics';
import { ProgressReportViewer } from '../ProgressReportViewer';
import { activeFacts } from '../../../../tests/fixtures/reportFacts';
import type { ReportFactsV1 } from '../../../types/reportFacts';

const markdown = '## Recorded Civics Results\n- Questions graded: 5\n- Correct: 3\n\n---\n*Disclaimer: ImmiGO is not affiliated.*';

const oldReport = {
  id: 'r-1',
  date: '2026-12-04',
  report_markdown: markdown,
};

const factsReport = {
  id: 'r-2',
  date: '2026-12-08',
  report_markdown: markdown,
  report_facts: activeFacts,
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderViewer(overrides: Partial<Parameters<typeof ProgressReportViewer>[0]> = {}) {
  return render(
    <ProgressReportViewer
      report={oldReport}
      onClose={vi.fn()}
      onPrint={vi.fn()}
      isMobile={false}
      isToday={false}
      {...overrides}
    />,
  );
}

describe('ProgressReportViewer', () => {
  it('renders the report title, date and markdown content', () => {
    renderViewer();

    expect(screen.getByText('Progress Report')).not.toBeNull();
    expect(screen.getByText('Questions graded: 5')).not.toBeNull();
    expect(screen.getByText(/ImmiGO is not affiliated/)).not.toBeNull();
  });

  it('closes on Escape', () => {
    const onClose = vi.fn();
    renderViewer({ onClose });

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('prints the current revision when Print is clicked', () => {
    const onPrint = vi.fn();
    renderViewer({ onPrint });
    fireEvent.click(screen.getByText('Print / Save as PDF'));
    expect(onPrint).toHaveBeenCalledWith(oldReport);
  });

  it('renders full-screen on mobile and max-w-3xl on desktop', () => {
    const { rerender } = renderViewer({ isMobile: true });
    const mobilePanel = screen.getByText('Progress Report').closest('section')!;
    expect(mobilePanel.className).toContain('fixed');
    expect(mobilePanel.className).toContain('inset-0');
    expect(mobilePanel.className).toContain('h-full');

    rerender(
      <ProgressReportViewer
        report={oldReport}
        onClose={vi.fn()}
        onPrint={vi.fn()}
        isMobile={false}
        isToday={false}
      />,
    );
    expect(screen.getByText('Progress Report').closest('section')!.className).toContain('max-w-3xl');
  });

  it('renders chart sections in the approved order when facts are valid', () => {
    renderViewer({ report: factsReport, isToday: true, onStartPractice: vi.fn() });

    const headings = screen
      .getAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent);
    const expected = [
      'Today at a glance',
      "Today's answers",
      'Last 14 days',
      'Weekly Learning Goal',
      'Your question bank over time',
      'Focus areas',
      'Interview Simulations',
      'Reviews',
      'First try on your own',
      'English',
      'What went well',
      'What to practice next',
    ];
    expect(headings).toEqual(expected);
    expect(screen.getByText('What to practice next')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Start practice' })).toBeDefined();
    expect(screen.queryByText('Missed or partial questions')).toBeNull();
  });

  it('omits sections whose facts are missing', () => {
    const sparse: ReportFactsV1 = {
      ...activeFacts,
      simulations: null,
      reviews: null,
      firstTry30d: null,
      english: null,
    };
    renderViewer({ report: { ...factsReport, report_facts: sparse } });

    const headings = screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent);
    expect(headings).not.toContain('Interview Simulations');
    expect(headings).not.toContain('Reviews');
    expect(headings).not.toContain('First try on your own');
    expect(headings).not.toContain('English');
    expect(headings).toContain('Today at a glance');
  });

  it('falls back to markdown only for null facts', () => {
    renderViewer({ report: { ...oldReport, report_facts: null } });

    expect(screen.queryByText('Today at a glance')).toBeNull();
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByText('Questions graded: 5')).not.toBeNull();
  });

  it('falls back to markdown only and does not crash for malformed facts', () => {
    const malformed = { v: 1, today: 'nope' } as unknown as ReportFactsV1;
    renderViewer({ report: { ...oldReport, report_facts: malformed } });

    expect(screen.queryByText('Today at a glance')).toBeNull();
    expect(screen.getByText('Questions graded: 5')).not.toBeNull();
  });

  it('tracks report_opened with has_facts and report_table_toggled with a block id', () => {
    const track = vi.spyOn(analytics, 'track');
    renderViewer({ report: factsReport });

    expect(track).toHaveBeenCalledWith('report_opened', {
      has_facts: true,
      design_version: 1,
      account_date: '2026-12-08',
    });

    fireEvent.click(screen.getAllByText('Show as table')[0]);
    expect(track).toHaveBeenCalledWith('report_table_toggled', {
      block_id: 'today-answers',
      design_version: 1,
      account_date: '2026-12-08',
    });
  });

  it('tracks report_opened as false for old reports', () => {
    const track = vi.spyOn(analytics, 'track');
    renderViewer();

    expect(track).toHaveBeenCalledWith('report_opened', {
      has_facts: false,
      design_version: 1,
      account_date: '2026-12-04',
    });
  });
});
