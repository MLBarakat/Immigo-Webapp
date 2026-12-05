import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProgressReportViewer } from '../ProgressReportViewer';

const report = {
  id: 'r-1',
  date: '2026-12-04',
  report_markdown: '## Recorded Civics Results\n- Questions graded: 5\n- Correct: 3\n\n---\n*Disclaimer: ImmiGO is not affiliated.*',
};

afterEach(() => cleanup());

describe('ProgressReportViewer', () => {
  it('renders the report title, date and markdown content', () => {
    const onClose = vi.fn();
    const onPrint = vi.fn();
    render(<ProgressReportViewer report={report} onClose={onClose} onPrint={onPrint} isMobile={false} />);

    expect(screen.getByText('Progress Report')).not.toBeNull();
    expect(screen.getByText('Questions graded: 5')).not.toBeNull();
    expect(screen.getByText(/ImmiGO is not affiliated/)).not.toBeNull();
  });

  it('closes on Escape', () => {
    const onClose = vi.fn();
    const onPrint = vi.fn();
    render(<ProgressReportViewer report={report} onClose={onClose} onPrint={onPrint} isMobile={false} />);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('prints the current revision when Print is clicked', () => {
    const onPrint = vi.fn();
    render(<ProgressReportViewer report={report} onClose={vi.fn()} onPrint={onPrint} isMobile={false} />);
    fireEvent.click(screen.getByText('Print / Save as PDF'));
    expect(onPrint).toHaveBeenCalledWith(report);
  });

  it('renders full-screen on mobile', () => {
    render(<ProgressReportViewer report={report} onClose={vi.fn()} onPrint={vi.fn()} isMobile={true} />);
    const panel = screen.getByText('Progress Report').closest('section')!;
    expect(panel.className).toContain('fixed');
    expect(panel.className).toContain('inset-0');
    expect(panel.className).toContain('h-full');
  });
});
