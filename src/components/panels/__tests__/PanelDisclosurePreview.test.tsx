import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { PanelSubsection } from '../PanelSubsection';
import { PanelLayoutTestProvider } from './PanelLayoutTestProvider';

afterEach(cleanup);

function renderSubsection(preview: ReactNode, open: boolean) {
  return render(
    <PanelLayoutTestProvider overrides={{ 'left.questionMastery': open }}>
      <PanelSubsection
        layoutKey="left.questionMastery"
        title="Question Bank Coverage"
        iconKey="left.questionMastery"
        collapsedPreview={preview}
      >
        <p>Full details</p>
      </PanelSubsection>
    </PanelLayoutTestProvider>,
  );
}

describe('PanelDisclosure collapsedPreview (T1.10)', () => {
  it('renders the preview outside the toggle while collapsed', () => {
    const onExpand = vi.fn();
    renderSubsection(
      <button type="button" onClick={onExpand}>View focus area details</button>,
      false,
    );

    const preview = screen.getByTestId('panel-subsection-preview-left.questionMastery');
    expect(preview).toBeTruthy();
    expect(screen.queryByText('Full details')).toBeNull();

    // The preview link is not nested inside the header toggle.
    const toggle = screen.getByRole('button', { name: /Question Bank Coverage/ });
    expect(toggle.contains(preview)).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'View focus area details' }));
    expect(onExpand).toHaveBeenCalledOnce();
  });

  it('removes the preview and shows the body while expanded', () => {
    renderSubsection(<button type="button">View focus area details</button>, true);
    expect(screen.queryByTestId('panel-subsection-preview-left.questionMastery')).toBeNull();
    expect(screen.getByText('Full details')).toBeTruthy();
  });
});
