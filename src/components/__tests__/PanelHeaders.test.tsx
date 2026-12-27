import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import i18n from '../../i18n';
import type { ComponentProps } from 'react';
import { LeftPanel as LeftPanelBase } from '../LeftPanel';
import { RightPanel as RightPanelBase } from '../RightPanel';
import { PanelLayoutTestProvider } from '../panels/__tests__/PanelLayoutTestProvider';

// Panels read expansion from the layout provider. Defaults here are the §3.5 desktop-tall table.
const LeftPanel = (props: ComponentProps<typeof LeftPanelBase>) => (
  <PanelLayoutTestProvider><LeftPanelBase {...props} /></PanelLayoutTestProvider>
);
const RightPanel = (props: ComponentProps<typeof RightPanelBase>) => (
  <PanelLayoutTestProvider><RightPanelBase {...props} /></PanelLayoutTestProvider>
);
import { fetchWeeklyProgressStats } from '../../services/liveProgressService';
import { activePlan } from '../../../tests/fixtures/reportFacts';

vi.mock('../../services/liveProgressService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../services/liveProgressService')>();
  return {
    ...actual,
    // Matches the service contract: { reports, nextCursor }.
    fetchProgressReports: vi.fn().mockResolvedValue({ reports: [], nextCursor: null }),
    fetchWeeklyProgressStats: vi.fn().mockResolvedValue({
      answered: 7,
      correct: 4,
      incorrect: 2,
      partial: 1,
      accuracyPct: 57,
      missedItemIds: ['q2', 'q3', 'q4'],
    }),
  };
});

afterEach(async () => {
  cleanup();
  await i18n.changeLanguage('en-US');
});

const leftPanelProps = {
  isCollapsed: false,
  onToggleCollapse: vi.fn(),
  liveStats: null,
  conversationLength: 0,
};

describe('workspace panel headers', () => {
  it('orders left-panel sections and starts nested sections collapsed', () => {
    render(<LeftPanel {...leftPanelProps} />);

    const performance = screen.getByRole('button', { name: 'Performance & Reports' });
    const knowledgeBank = screen.getByRole('button', { name: 'USCIS Knowledge Bank' });
    const studyBank = screen.getByRole('button', { name: 'Study Materials' });
    const media = screen.getByRole('button', { name: 'Official USCIS Media' });
    const reports = screen.getByRole('button', { name: 'Daily Progress Reports' });

    expect(performance.compareDocumentPosition(knowledgeBank) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(performance.getAttribute('aria-expanded')).toBe('true');
    expect(knowledgeBank.getAttribute('aria-expanded')).toBe('true');
    expect(studyBank.getAttribute('aria-expanded')).toBe('false');
    expect(media.getAttribute('aria-expanded')).toBe('false');
    expect(reports.getAttribute('aria-expanded')).toBe('false');
  });

  it('keeps section headers in one scroll container and removes the weekly progress summary', () => {
    const { container } = render(<LeftPanel {...leftPanelProps} userId="user-1" />);

    const body = container.querySelector('aside > .flex.flex-1.min-h-0.flex-col');
    expect(body?.className).toContain('overflow-y-auto');
    expect(body?.className).toContain('overscroll-contain');
    expect(body?.querySelectorAll('.overflow-y-auto')).toHaveLength(0);
    expect(screen.queryByText('Weekly learning goal')).toBeNull();
    expect(screen.queryByText('7 of 10 graded answers')).toBeNull();
  });

  it('keeps focus on a section button when toggled', () => {
    render(<LeftPanel {...leftPanelProps} />);

    const performance = screen.getByRole('button', { name: 'Performance & Reports' });
    performance.focus();
    fireEvent.click(performance);

    expect(document.activeElement).toBe(performance);
    expect(performance.getAttribute('aria-expanded')).toBe('false');
  });

  it('orders collapsed-rail shortcuts by section and opens the selected section', () => {
    const props = { ...leftPanelProps, isCollapsed: true };
    const { rerender } = render(<LeftPanel {...props} />);
    const shortcuts = screen.getAllByRole('button').filter((button) => button.hasAttribute('aria-label'));

    expect(shortcuts.slice(1).map((button) => button.getAttribute('aria-label'))).toEqual([
      "Open Today's Analysis",
      'Open Daily Progress Reports',
      'Open USCIS Knowledge Bank',
      'Open USCIS Media',
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'Open Daily Progress Reports' }));
    rerender(<LeftPanel {...props} isCollapsed={false} />);

    expect(screen.getByRole('button', { name: 'Performance & Reports' }).getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('button', { name: 'Daily Progress Reports' }).getAttribute('aria-expanded')).toBe('true');
  });

  it('labels answer accuracy, response completeness, and English practice as not measured', () => {
    render(
      <LeftPanel
        {...leftPanelProps}
        conversationLength={1}
        liveStats={{
          answered: 1,
          correct: 1,
          incorrect: 0,
          partial: 0,
          accuracyPct: 100,
          missedItemIds: [],
        }}
      />
    );

    expect(screen.getAllByText('Not measured')).toHaveLength(5);
  });

  it('switches away from an unfinished Standard Interview without a pause dialog', () => {
    const onSimulationModeChange = vi.fn().mockResolvedValue(true);
    const props = {
      isCollapsed: false,
      onToggleCollapse: vi.fn(),
      simulationMode: 'standard' as const,
      onSimulationModeChange,
      testVersion: '2020' as const,
      onTestVersionChange: vi.fn(),
      includeEnglishSimulation: false,
      onIncludeEnglishSimulationChange: vi.fn(),
      onClearSession: vi.fn(),
      onDownloadTranscript: vi.fn(),
      conversationLength: 0,
      appStatus: 'idle' as const,
      hasUnfinishedStandardInterview: true,
      onResumeStandardInterview: vi.fn(),
      onStartNewStandardInterview: vi.fn(),
    };

    render(<RightPanel {...props} />);
    fireEvent.click(screen.getByRole('radio', { name: /study mode/i }));

    // F-04: leaving an unfinished Standard Interview is itself the pause
    // decision, so the selection commits immediately with no confirmation.
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onSimulationModeChange).toHaveBeenCalledWith('study');
  });

  it('commits the mode selection before a transition reports failure', () => {
    const onSimulationModeChange = vi.fn().mockResolvedValue(false);
    const props = {
      isCollapsed: false,
      onToggleCollapse: vi.fn(),
      simulationMode: 'standard' as const,
      onSimulationModeChange,
      testVersion: '2020' as const,
      onTestVersionChange: vi.fn(),
      includeEnglishSimulation: false,
      onIncludeEnglishSimulationChange: vi.fn(),
      onClearSession: vi.fn(),
      onDownloadTranscript: vi.fn(),
      conversationLength: 0,
      appStatus: 'idle' as const,
      hasUnfinishedStandardInterview: true,
    };

    render(<RightPanel {...props} />);
    fireEvent.click(screen.getByRole('radio', { name: /study mode/i }));

    expect(onSimulationModeChange).toHaveBeenCalledWith('study');
    expect(screen.queryByRole('dialog')).toBeNull();
    // The conversation surface owns transition failures; the panel must not
    // keep a stale decision prompt open or invent a second error surface.
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps the rendered mode controlled by the parent when a transition fails', async () => {
    const onSimulationModeChange = vi.fn().mockResolvedValue(false);
    const props = {
      isCollapsed: false,
      onToggleCollapse: vi.fn(),
      simulationMode: 'practice' as const,
      onSimulationModeChange,
      testVersion: '2020' as const,
      onTestVersionChange: vi.fn(),
      includeEnglishSimulation: false,
      onIncludeEnglishSimulationChange: vi.fn(),
      onClearSession: vi.fn(),
      onDownloadTranscript: vi.fn(),
      conversationLength: 0,
      appStatus: 'idle' as const,
    };

    render(<RightPanel {...props} />);
    fireEvent.click(screen.getByRole('radio', { name: /study mode/i }));

    await waitFor(() => expect(onSimulationModeChange).toHaveBeenCalledWith('study'));
    // RightPanel does not roll back locally; the parent keeps the selected
    // mode and useConversation/CenterPanel surface the transition error.
    expect((screen.getByRole('radio', { name: /practice mode/i }) as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('offers resume or new when returning to Standard with an unfinished interview', () => {
    const onResumeStandardInterview = vi.fn();
    const onStartNewStandardInterview = vi.fn();
    const props = {
      isCollapsed: false,
      onToggleCollapse: vi.fn(),
      simulationMode: 'practice' as const,
      onSimulationModeChange: vi.fn(),
      testVersion: '2020' as const,
      onTestVersionChange: vi.fn(),
      includeEnglishSimulation: false,
      onIncludeEnglishSimulationChange: vi.fn(),
      onClearSession: vi.fn(),
      onDownloadTranscript: vi.fn(),
      conversationLength: 0,
      appStatus: 'idle' as const,
      hasUnfinishedStandardInterview: true,
      onResumeStandardInterview,
      onStartNewStandardInterview,
    };

    render(<RightPanel {...props} />);
    fireEvent.click(screen.getByRole('radio', { name: /interview simulation/i }));

    expect(screen.getByRole('dialog', { name: /unfinished interview simulation/i })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: /resume interview/i }));
    expect(onResumeStandardInterview).toHaveBeenCalledOnce();
    expect(onStartNewStandardInterview).not.toHaveBeenCalled();
  });

  it('hides the Library title in the mobile header while keeping the desktop title', () => {
    const { rerender } = render(<LeftPanel {...leftPanelProps} isMobile />);

    expect(screen.queryByText('Library')).toBeNull();
    expect(screen.getByText('USCIS Knowledge Bank')).toBeDefined();

    rerender(<LeftPanel {...leftPanelProps} />);

    expect(screen.getByText('Library')).toBeDefined();
  });

  it('keeps the coverage header and focus-area details independent and remembered (L-1, L-2, L-5)', () => {
    render(
      <PanelLayoutTestProvider overrides={{ 'left.questionMastery': true }}>
        <LeftPanelBase
          {...leftPanelProps}
          userId="user-1"
          recommendationPanel={activePlan}
          weeklyGradedAnswerTarget={60}
        />
      </PanelLayoutTestProvider>,
    );

    const header = screen.getByRole('button', { name: 'Question Bank Coverage' });
    expect(header.getAttribute('aria-expanded')).toBe('true');
    const details = screen.getByTestId('coverage-details-toggle');
    expect(details.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByTestId('mastery-category-geography')).toBeNull();

    fireEvent.click(details);
    expect(details.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByTestId('mastery-category-geography')).toBeTruthy();
    // The subsection header is not affected by the details toggle.
    expect(header.getAttribute('aria-expanded')).toBe('true');

    // Collapsing the whole subsection removes the body but remembers both states.
    fireEvent.click(header);
    expect(header.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByTestId('coverage-details-toggle')).toBeNull();

    fireEvent.click(header);
    expect(header.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByTestId('coverage-details-toggle').getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByTestId('mastery-category-geography')).toBeTruthy();
  });

  it('collapses Question Bank Coverage to the header only, with no preview (L-1)', () => {
    render(
      <PanelLayoutTestProvider overrides={{ 'left.questionMastery': false }}>
        <LeftPanelBase
          {...leftPanelProps}
          userId="user-1"
          recommendationPanel={activePlan}
          weeklyGradedAnswerTarget={60}
        />
      </PanelLayoutTestProvider>,
    );

    const header = screen.getByRole('button', { name: 'Question Bank Coverage' });
    expect(header.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('View focus area details')).toBeNull();
    expect(screen.queryByTestId('mastery-section')).toBeNull();
  });

  it('does not fetch weekly progress for the left panel', () => {
    vi.mocked(fetchWeeklyProgressStats).mockClear();
    render(<LeftPanel {...leftPanelProps} userId="user-1" accountTimezone="America/Chicago" />);

    expect(fetchWeeklyProgressStats).not.toHaveBeenCalled();
  });

  it('shows Progress between Today\'s Analysis and coverage only when reporting exists', async () => {
    vi.mocked(fetchWeeklyProgressStats).mockClear();
    const { rerender } = render(
      <LeftPanel
        {...leftPanelProps}
        userId="user-1"
        recommendationPanel={activePlan}
        weeklyGradedAnswerTarget={60}
      />,
    );

    const progress = screen.getByRole('button', { name: 'Progress' });
    const analytics = screen.getByRole('button', { name: "Today's Analysis" });
    const coverage = screen.getByRole('button', { name: 'Question Bank Coverage' });
    expect(analytics.compareDocumentPosition(progress) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(progress.compareDocumentPosition(coverage) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByTestId('progress-panel')).toBeDefined();

    await waitFor(() => expect(fetchWeeklyProgressStats).toHaveBeenCalled());
    expect(fetchWeeklyProgressStats).toHaveBeenCalledWith('user-1', 'UTC', undefined, '2020');

    rerender(
      <LeftPanel
        {...leftPanelProps}
        userId="user-1"
        recommendationPanel={null}
        weeklyGradedAnswerTarget={60}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Progress' })).toBeNull();
  });

  it('hides the Controls title in the mobile header while keeping the desktop title', () => {
    const rightPanelProps = {
      isCollapsed: false,
      onToggleCollapse: vi.fn(),
      simulationMode: 'standard' as const,
      onSimulationModeChange: vi.fn(),
      testVersion: '2020' as const,
      onTestVersionChange: vi.fn(),
      includeEnglishSimulation: false,
      onIncludeEnglishSimulationChange: vi.fn(),
      onClearSession: vi.fn(),
      onDownloadTranscript: vi.fn(),
      conversationLength: 0,
      appStatus: 'idle' as const,
    };
    const { rerender } = render(<RightPanel {...rightPanelProps} isMobile />);

    expect(screen.queryByText('Controls')).toBeNull();
    expect(screen.getByText('Learning Modes')).toBeDefined();

    rerender(<RightPanel {...rightPanelProps} />);

    expect(screen.getByText('Controls')).toBeDefined();
  });

  it('mirrors the desktop library header in Arabic without moving the physical panel border', async () => {
    await i18n.changeLanguage('ar-SA');
    const { container } = render(<LeftPanel {...leftPanelProps} />);

    const aside = container.querySelector('aside');
    const title = screen.getByText(String(i18n.t('workspace.left.title', { ns: 'conversation' })));
    const titleGroup = title.parentElement as HTMLElement;
    const header = titleGroup.parentElement as HTMLElement;

    expect(aside?.className).toContain('border-r');
    expect(aside?.className).not.toContain('border-l');
    expect(header.className).toContain('flex-row-reverse');
    expect(header.firstElementChild).toBe(titleGroup);
  });

  it('keeps the controls panel border on the physical left in Arabic', async () => {
    await i18n.changeLanguage('ar-SA');
    const { container } = render(
      <RightPanel
        isCollapsed={false}
        onToggleCollapse={vi.fn()}
        simulationMode="standard"
        onSimulationModeChange={vi.fn()}
        testVersion="2020"
        onTestVersionChange={vi.fn()}
        includeEnglishSimulation={false}
        onIncludeEnglishSimulationChange={vi.fn()}
        onClearSession={vi.fn()}
        onDownloadTranscript={vi.fn()}
        conversationLength={0}
        appStatus="idle"
      />
    );

    const aside = container.querySelector('aside');
    expect(aside?.className).toContain('border-l');
    expect(aside?.className).not.toContain('border-r');
  });
  it('runs the 60-second report refresh only while the Daily Progress Reports archive is open', () => {
    const setIntervalSpy = vi.spyOn(window, 'setInterval');
    const { unmount } = render(
      <PanelLayoutTestProvider overrides={{ 'left.dailyReports': false }}>
        <LeftPanelBase {...leftPanelProps} userId="user-1" />
      </PanelLayoutTestProvider>,
    );
    expect(setIntervalSpy.mock.calls.some(([, ms]) => ms === 60_000)).toBe(false);
    unmount();

    setIntervalSpy.mockClear();
    render(
      <PanelLayoutTestProvider overrides={{ 'left.dailyReports': true }}>
        <LeftPanelBase {...leftPanelProps} userId="user-1" />
      </PanelLayoutTestProvider>,
    );
    expect(setIntervalSpy.mock.calls.some(([, ms]) => ms === 60_000)).toBe(true);
    setIntervalSpy.mockRestore();
  });

  it('reserves scroll padding below sticky section headers in both panel scrollers', () => {
    const leftView = render(<LeftPanel {...leftPanelProps} />);
    expect(leftView.getByTestId('panel-scroll').className).toContain('scroll-pt-12');
    leftView.unmount();

    const rightView = render(
      <RightPanel
        isCollapsed={false}
        onToggleCollapse={vi.fn()}
        simulationMode="standard"
        onSimulationModeChange={vi.fn()}
        testVersion="2020"
        onTestVersionChange={vi.fn()}
        includeEnglishSimulation={false}
        onIncludeEnglishSimulationChange={vi.fn()}
        onClearSession={vi.fn()}
        onDownloadTranscript={vi.fn()}
        conversationLength={0}
        appStatus="idle"
      />
    );
    expect(rightView.getByTestId('panel-scroll').className).toContain('scroll-pt-12');
  });
});
