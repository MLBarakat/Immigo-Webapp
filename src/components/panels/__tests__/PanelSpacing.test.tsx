import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ComponentProps } from 'react';
import { LeftPanel } from '../../LeftPanel';
import { RightPanel } from '../../RightPanel';
import { PanelLayoutTestProvider, ALL_PANELS_OPEN } from './PanelLayoutTestProvider';

vi.mock('../../../services/liveProgressService', () => ({
  fetchProgressReports: vi.fn().mockResolvedValue({ reports: [], nextCursor: null }),
  fetchWeeklyProgressStats: vi.fn().mockResolvedValue(null),
}));

afterEach(cleanup);

const leftProps: ComponentProps<typeof LeftPanel> = {
  isCollapsed: false,
  onToggleCollapse: vi.fn(),
  liveStats: null,
  conversationLength: 0,
};

const rightProps: ComponentProps<typeof RightPanel> = {
  isCollapsed: false,
  onToggleCollapse: vi.fn(),
  simulationMode: 'practice',
  onSimulationModeChange: vi.fn(),
  testVersion: '2020',
  onTestVersionChange: vi.fn(),
  includeEnglishSimulation: false,
  onIncludeEnglishSimulationChange: vi.fn(),
  onClearSession: vi.fn(),
  onDownloadTranscript: vi.fn(),
  conversationLength: 0,
  appStatus: 'idle',
};

function renderLeft(overrides: Partial<ComponentProps<typeof LeftPanel>> = {}) {
  return render(
    <PanelLayoutTestProvider overrides={ALL_PANELS_OPEN}>
      <LeftPanel {...leftProps} {...overrides} />
    </PanelLayoutTestProvider>,
  );
}

function renderRight(overrides: Partial<ComponentProps<typeof RightPanel>> = {}) {
  return render(
    <PanelLayoutTestProvider overrides={ALL_PANELS_OPEN}>
      <RightPanel {...rightProps} {...overrides} />
    </PanelLayoutTestProvider>,
  );
}

describe('panel spacing contract (T1.2)', () => {
  it('uses the identical scroll-container classes in both panels, with PanelStack as the only child', () => {
    const left = renderLeft();
    const leftScroll = left.getByTestId('panel-scroll');
    const leftClass = leftScroll.className;
    expect(leftClass).toContain('overflow-y-auto');
    expect(leftClass).toContain('overscroll-contain');
    expect(leftClass).toContain('p-3');
    expect(leftScroll.children).toHaveLength(1);
    expect(leftScroll.firstElementChild?.getAttribute('data-testid')).toBe('panel-stack');
    cleanup();

    const right = renderRight();
    const rightScroll = right.getByTestId('panel-scroll');
    expect(rightScroll.className).toBe(leftClass);
    expect(rightScroll.children).toHaveLength(1);
    expect(rightScroll.firstElementChild?.getAttribute('data-testid')).toBe('panel-stack');
  });

  it('gives section and subsection surfaces the §4.1 classes without ad-hoc borders', () => {
    const { getByTestId } = renderLeft();

    const section = getByTestId('panel-section-left.performance');
    expect(section.className).toContain('rounded-2xl');
    expect(section.className).toContain('bg-art-blue-50');
    expect(section.className).toContain('p-3');
    expect(section.className).not.toContain('border ');

    const subsection = getByTestId('panel-subsection-left.sessionAnalytics');
    expect(subsection.className).toContain('rounded-xl');
    expect(subsection.className).toContain('border');
    expect(subsection.className).toContain('bg-surface-raised');
    expect(subsection.className).toContain('p-2.5');
  });
});

describe('subsection dividers (T1.3)', () => {
  it('section bodies stack children with gap-2 and never draw a divider', () => {
    const { getByTestId } = renderLeft();
    const body = getByTestId('panel-section-body-left.performance');

    expect(body.className).toContain('flex');
    expect(body.className).toContain('flex-col');
    expect(body.className).toContain('gap-2');
    expect(body.className).not.toContain('border-t');
    expect(body.querySelector('.border-t')).toBeNull();
  });

  it('subsection bodies stack children with gap-2 and never draw a divider', () => {
    const { getByTestId } = renderLeft();
    const body = getByTestId('panel-subsection-body-left.sessionAnalytics');

    expect(body.className).toContain('flex');
    expect(body.className).toContain('flex-col');
    expect(body.className).toContain('gap-2');
    expect(body.className).not.toContain('border-t');
  });

  it('keeps the right panel free of ad-hoc section dividers inside the stack', () => {
    const { getByTestId } = renderRight();
    const scroll = getByTestId('panel-scroll');
    const stack = getByTestId('panel-stack');

    // Separators are owned by PanelStack, never nested inside a section.
    for (const section of Array.from(stack.querySelectorAll('section'))) {
      expect(section.querySelector('[role="separator"]')).toBeNull();
    }
    // The old ad-hoc empty divider divs are gone: the scroll container has a single stack child.
    expect(scroll.children).toHaveLength(1);
  });
});
