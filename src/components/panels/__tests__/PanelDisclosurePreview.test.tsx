import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PanelSubsection } from '../PanelSubsection';
import { PanelLayoutTestProvider } from './PanelLayoutTestProvider';

afterEach(cleanup);

function renderSubsection(open: boolean) {
  return render(
    <PanelLayoutTestProvider overrides={{ 'left.questionMastery': open }}>
      <PanelSubsection
        layoutKey="left.questionMastery"
        title="Question Bank Coverage"
        iconKey="left.questionMastery"
      >
        <p>Full details</p>
      </PanelSubsection>
    </PanelLayoutTestProvider>,
  );
}

describe('PanelDisclosure collapsed state (PR-D L-1)', () => {
  it('renders the header only while collapsed and never a preview node', () => {
    renderSubsection(false);

    const toggle = screen.getByRole('button', { name: /Question Bank Coverage/ });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('Full details')).toBeNull();
    expect(screen.queryByTestId('panel-subsection-preview-left.questionMastery')).toBeNull();
  });

  it('shows the body after toggling the header open', () => {
    renderSubsection(false);

    fireEvent.click(screen.getByRole('button', { name: /Question Bank Coverage/ }));

    expect(screen.getByText('Full details')).toBeTruthy();
    expect(screen.queryByTestId('panel-subsection-preview-left.questionMastery')).toBeNull();
  });
});
