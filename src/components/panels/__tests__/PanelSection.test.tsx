import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import i18n from '../../../i18n';
import { PanelSection } from '../PanelSection';
import { PanelSubsection } from '../PanelSubsection';
import { PanelLayoutTestProvider } from './PanelLayoutTestProvider';
import { PanelLayoutProvider } from '../PanelLayoutProvider';
import type { PanelLayoutValue } from '../panelLayoutContext';

afterEach(async () => {
  cleanup();
  await i18n.changeLanguage('en-US');
});

const helpBody = 'Explains the section.';

describe('PanelSection (T-1.10)', () => {
  it('renders the title as a heading whose button reports aria-expanded and controls the body', () => {
    render(
      <PanelLayoutTestProvider overrides={{ 'left.performance': true }}>
        <PanelSection layoutKey="left.performance" title="Performance & Exports" iconKey="left.performance">
          <p>Body content</p>
        </PanelSection>
      </PanelLayoutTestProvider>,
    );

    const toggle = screen.getByRole('button', { name: 'Performance & Exports' });
    expect(toggle.closest('h2')).not.toBeNull();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const controls = toggle.getAttribute('aria-controls');
    expect(controls).toBeTruthy();
    expect(document.getElementById(controls!)?.textContent).toContain('Body content');
  });

  it('uses layoutKey for the test id and for the stored key (never the reserved React key prop)', () => {
    render(
      <PanelLayoutTestProvider>
        <PanelSection layoutKey="right.controls" title="Controls" iconKey="right.controls">
          <p>x</p>
        </PanelSection>
      </PanelLayoutTestProvider>,
    );
    expect(screen.getByTestId('panel-section-right.controls')).toBeTruthy();
  });

  it('when collapsed, unmounts the body, drops aria-controls, and reports aria-expanded=false', () => {
    render(
      <PanelLayoutTestProvider overrides={{ 'right.controls': false }}>
        <PanelSection layoutKey="right.controls" title="Controls" iconKey="right.controls">
          <p>Hidden body</p>
        </PanelSection>
      </PanelLayoutTestProvider>,
    );
    const toggle = screen.getByRole('button', { name: 'Controls' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('aria-controls')).toBeNull();
    expect(screen.queryByText('Hidden body')).toBeNull();
  });

  it('a click on the toggle flips the stored state through the layout context', () => {
    render(
      <PanelLayoutTestProvider overrides={{ 'right.controls': false }}>
        <PanelSection layoutKey="right.controls" title="Controls" iconKey="right.controls">
          <p>Toggled body</p>
        </PanelSection>
      </PanelLayoutTestProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Controls' }));
    expect(screen.getByRole('button', { name: 'Controls' }).getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Toggled body')).toBeTruthy();
  });

  it('calls the context toggle with the layout key (per-class persistence is the hook’s job, tested in useWorkspaceLayout)', () => {
    const toggle = vi.fn();
    const value: PanelLayoutValue = {
      deviceClass: 'mobile',
      isOpen: () => false,
      toggle,
      setOpen: vi.fn(),
    };
    render(
      <PanelLayoutProvider value={value}>
        <PanelSection layoutKey="right.learningModes" title="Learning Modes" iconKey="right.learningModes">
          <p>x</p>
        </PanelSection>
      </PanelLayoutProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Learning Modes' }));
    expect(toggle).toHaveBeenCalledWith('right.learningModes');
  });

  it('keeps the help trigger as a sibling of the toggle: clicking help never toggles the section', () => {
    const toggle = vi.fn();
    const value: PanelLayoutValue = { deviceClass: 'desktop', isOpen: () => true, toggle, setOpen: vi.fn() };
    render(
      <PanelLayoutProvider value={value}>
        <PanelSection
          layoutKey="right.learningProfile"
          title="Learning profile"
          iconKey="right.learningProfile"
          help={{ label: 'About learning profile', title: 'Learning profile', structured: { purpose: helpBody } }}
        >
          <p>x</p>
        </PanelSection>
      </PanelLayoutProvider>,
    );

    const toggleButton = screen.getByRole('button', { name: 'Learning profile' });
    expect(within(toggleButton).queryByRole('button')).toBeNull();
    expect(toggleButton.querySelector('button')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'About learning profile' }));
    expect(toggle).not.toHaveBeenCalled();
  });

  it('never nests a button inside a button', () => {
    const { container } = render(
      <PanelLayoutTestProvider>
        <PanelSection
          layoutKey="left.performance"
          title="Performance & Exports"
          iconKey="left.performance"
          help={{ label: 'About performance', title: 'Performance', structured: { purpose: helpBody } }}
        >
          <p>x</p>
        </PanelSection>
      </PanelLayoutTestProvider>,
    );
    expect(container.querySelectorAll('button button')).toHaveLength(0);
  });

  it('uses a native button, so Enter and Space activate it through the browser (keyboard path is verified in the R3 Playwright pass)', () => {
    render(
      <PanelLayoutTestProvider overrides={{ 'right.controls': false }}>
        <PanelSection layoutKey="right.controls" title="Controls" iconKey="right.controls">
          <p>x</p>
        </PanelSection>
      </PanelLayoutTestProvider>,
    );
    const toggle = screen.getByRole('button', { name: 'Controls' });
    expect(toggle.tagName).toBe('BUTTON');
    expect(toggle.getAttribute('type')).toBe('button');
  });

  it('a collapsed section reserves only its header strip, so first-visit headers stay in the viewport (E-1.1)', () => {
    render(
      <PanelLayoutTestProvider overrides={{ 'right.controls': false }}>
        <PanelSection layoutKey="right.controls" title="Controls" iconKey="right.controls">
          <p>x</p>
        </PanelSection>
      </PanelLayoutTestProvider>,
    );
    const surface = screen.getByTestId('panel-section-right.controls');
    expect(surface.getAttribute('data-open')).toBe('false');
    expect(surface.className).toContain('data-[open=false]:py-0');
    // Horizontal padding is untouched; only the collapsed vertical padding goes.
    expect(surface.className).toContain('p-3');
  });

  it('marks an open section so the collapsed padding override never applies', () => {
    render(
      <PanelLayoutTestProvider overrides={{ 'right.controls': true }}>
        <PanelSection layoutKey="right.controls" title="Controls" iconKey="right.controls">
          <p>x</p>
        </PanelSection>
      </PanelLayoutTestProvider>,
    );
    const surface = screen.getByTestId('panel-section-right.controls');
    expect(surface.getAttribute('data-open')).toBe('true');
    expect(surface.className).toContain('data-[open=false]:py-0');
  });

  it('uses the surface tokens from §3.1 (pale-blue level-1 region)', () => {
    render(
      <PanelLayoutTestProvider>
        <PanelSection layoutKey="right.controls" title="Controls" iconKey="right.controls">
          <p>x</p>
        </PanelSection>
      </PanelLayoutTestProvider>,
    );
    expect(screen.getByTestId('panel-section-right.controls').className).toContain('bg-art-blue-50');
    expect(screen.getByTestId('panel-section-right.controls').className).toContain('rounded-2xl');
  });

  it('mirrors the header row in Arabic (ar-SA, RTL)', async () => {
    await i18n.changeLanguage('ar-SA');
    render(
      <PanelLayoutTestProvider>
        <PanelSection layoutKey="right.controls" title="Controls" iconKey="right.controls">
          <p>x</p>
        </PanelSection>
      </PanelLayoutTestProvider>,
    );
    const toggle = screen.getByRole('button', { name: 'Controls' });
    expect(toggle.className).toContain('flex-row-reverse');
  });

  it('throws when used without a PanelLayoutProvider, so a missing provider is never silent', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() =>
      render(
        <PanelSection layoutKey="right.controls" title="Controls" iconKey="right.controls">
          <p>x</p>
        </PanelSection>,
      ),
    ).toThrow(/PanelLayoutProvider/);
    consoleError.mockRestore();
  });
});

describe('PanelSubsection (T-1.12 surfaces)', () => {
  it('renders a level-2 white surface with an h3 title and the same toggle contract', () => {
    render(
      <PanelLayoutTestProvider overrides={{ 'left.studyBank': false }}>
        <PanelSubsection layoutKey="left.studyBank" title="USCIS Study Bank" iconKey="left.studyBank">
          <p>Study items</p>
        </PanelSubsection>
      </PanelLayoutTestProvider>,
    );
    const toggle = screen.getByRole('button', { name: 'USCIS Study Bank' });
    expect(toggle.closest('h3')).not.toBeNull();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('Study items')).toBeNull();
    expect(screen.getByTestId('panel-subsection-left.studyBank').className).toContain('bg-surface-raised');
  });

  it('a collapsed subsection also reserves only its header strip (E-1.1)', () => {
    render(
      <PanelLayoutTestProvider overrides={{ 'left.questionMastery': false }}>
        <PanelSubsection layoutKey="left.questionMastery" title="Question Mastery" iconKey="left.questionMastery">
          <p>Mastery details</p>
        </PanelSubsection>
      </PanelLayoutTestProvider>,
    );
    const surface = screen.getByTestId('panel-subsection-left.questionMastery');
    expect(surface.getAttribute('data-open')).toBe('false');
    expect(surface.className).toContain('data-[open=false]:py-0');
    expect(surface.className).toContain('p-2.5');
  });
});
