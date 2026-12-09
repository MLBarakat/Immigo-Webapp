import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SegmentBar } from '../SegmentBar';

afterEach(cleanup);

const segments = [
  { key: 'strong', label: 'Strong', count: 34, colorClass: 'text-status-strong' },
  { key: 'learning', label: 'Learning', count: 25, colorClass: 'text-status-learning' },
  { key: 'reviewAgain', label: 'Review again', count: 2, colorClass: 'text-status-review' },
  { key: 'notStarted', label: 'Not started', count: 67, colorClass: 'text-status-not-started' },
];

describe('SegmentBar', () => {
  it('renders a labelled stacked bar with proportional, non-zero widths', () => {
    render(<SegmentBar segments={segments} ariaLabel="Coverage" summary="34 Strong of 128" />);
    const bar = screen.getByRole('img', { name: 'Coverage' });
    expect(bar).toBeTruthy();
    const rects = Array.from(bar.querySelectorAll('rect'));
    expect(rects).toHaveLength(4);
    const widths = rects.map((rect) => Number(rect.getAttribute('width')));
    expect(widths.every((width) => width > 0)).toBe(true);
    // Not started (67) is more than twice Strong (34).
    expect(widths[3]).toBeGreaterThan(widths[0]);
  });

  it('shows the legend with labels and counts, and the table view', () => {
    render(
      <SegmentBar
        segments={segments}
        ariaLabel="Coverage"
        summary="summary"
        tableRows={{ headings: ['Status', 'Count'], rows: [['Strong', '34']] }}
      />,
    );
    expect(screen.getByText('34 Strong')).toBeTruthy();
    fireEvent.click(screen.getByText('Show as table'));
    expect(screen.getByRole('table').textContent).toContain('Status');
    expect(screen.getByRole('table').textContent).toContain('34');
  });

  it('shows a tooltip on hover and on keyboard focus', () => {
    render(<SegmentBar segments={segments} ariaLabel="Coverage" summary="summary" />);
    const strong = screen.getByLabelText('Strong: 34');
    fireEvent.mouseEnter(strong);
    expect(screen.getByRole('tooltip').textContent).toBe('Strong: 34');
    fireEvent.mouseLeave(strong);
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.focus(strong);
    expect(screen.getByRole('tooltip').textContent).toBe('Strong: 34');
  });

  it('renders an empty track at zero instead of zero-width segments', () => {
    render(<SegmentBar segments={segments.map((s) => ({ ...s, count: 0 }))} ariaLabel="Coverage" summary="not measured" />);
    expect(screen.queryByTestId('segment-strong')).toBeNull();
    expect(screen.getByRole('img', { name: 'Coverage' })).toBeTruthy();
  });
});
