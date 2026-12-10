import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReportArchive } from '../ReportArchive';
import type { ProgressReport } from '../../../services/liveProgressService';
import { activeFacts } from '../../../../tests/fixtures/reportFacts';

const labels = {
  todayInProgress: 'Today · in progress',
  final: 'Final',
  updated: 'Updated',
  loadMore: 'Load more',
  empty: 'No reports yet',
  printSavePdf: 'Print / Save as PDF',
};

const today = '2026-12-04';
const todayLabel = new Date(`${today}T00:00:00`).toLocaleDateString();
const reports = [
  { id: 'r-today', date: today, report_markdown: '## Recorded Civics Results\n- No questions graded.', updated_at: '2026-12-04T10:00:00Z' },
  {
    id: 'r-yesterday',
    date: '2026-12-03',
    report_markdown: '## Recorded Civics Results\n- Questions graded: 5',
    updated_at: '2026-12-03T09:00:00Z',
    report_facts: activeFacts,
  },
];

afterEach(() => cleanup());

function renderArchive(props: Partial<{
  reports: typeof reports;
  nextCursor: string | null;
  isLoading: boolean;
  onLoadMore: () => void;
  onSelectReport: (report: ProgressReport) => void;
}> = {}) {
  return render(
    <ReportArchive
      reports={props.reports ?? reports}
      nextCursor={props.nextCursor ?? null}
      isLoading={props.isLoading ?? false}
      todayDate={today}
      onLoadMore={props.onLoadMore ?? vi.fn()}
      onSelectReport={props.onSelectReport ?? vi.fn()}
      labels={labels}
    />,
  );
}

describe('ReportArchive', () => {
  it('renders no disclosure frame or toggle of its own (owned by PanelSubsection)', () => {
    const { container } = renderArchive();
    expect(container.querySelector('section')).toBeNull();
    expect(container.querySelector('[aria-expanded]')).toBeNull();
  });

  it('lists reports with today/in-progress and final labels', () => {
    renderArchive();
    expect(screen.getByText(labels.todayInProgress)).not.toBeNull();
    expect(screen.getByText(labels.final)).not.toBeNull();
  });

  it('shows the facts summary line when a report has facts', () => {
    renderArchive();
    expect(screen.getByText('14 answered · 10 correct')).not.toBeNull();
  });

  it('omits the facts summary line for old reports', () => {
    renderArchive({ reports: [reports[0]] });
    expect(screen.queryByText(/answered ·/)).toBeNull();
  });

  it('shows the empty state when there are no reports', () => {
    renderArchive({ reports: [] });
    expect(screen.getByText(labels.empty)).not.toBeNull();
  });

  it('shows Load more when a cursor exists and calls the loader', () => {
    const onLoadMore = vi.fn();
    renderArchive({ nextCursor: '2026-12-02', onLoadMore });
    expect(screen.getByText(labels.loadMore)).not.toBeNull();
    fireEvent.click(screen.getByText(labels.loadMore));
    expect(onLoadMore).toHaveBeenCalledOnce();
  });

  it('opens the viewer when a report row is clicked', () => {
    const onSelectReport = vi.fn();
    renderArchive({ onSelectReport });
    fireEvent.click(screen.getByText(todayLabel).closest('button')!);
    expect(onSelectReport).toHaveBeenCalledTimes(1);
    const [clicked] = onSelectReport.mock.calls[0];
    expect(clicked.id).toBe('r-today');
  });
});
