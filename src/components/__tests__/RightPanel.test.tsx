import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ComponentProps } from 'react';
import { RightPanel as RightPanelBase } from '../RightPanel';
import { PanelLayoutTestProvider, ALL_PANELS_OPEN } from '../panels/__tests__/PanelLayoutTestProvider';

// Sections are closed by default (§3.5), so these content tests open every panel first.
const RightPanel = (props: ComponentProps<typeof RightPanelBase>) => (
  <PanelLayoutTestProvider overrides={ALL_PANELS_OPEN}><RightPanelBase {...props} /></PanelLayoutTestProvider>
);
import type { RecommendationPanelState } from '../../utils/recommendationActions';

function makePanel(overrides: Partial<RecommendationPanelState> = {}): RecommendationPanelState {
  return {
    engineVersion: 'reco-1.0.0',
    generatedAt: '2026-11-29T00:00:00.000Z',
    degraded: false,
    snapshotId: 'snapshot-1',
    coverage: { seen: 12, mastered: 8, poolSize: 128 },
    categories: [
      {
        categoryId: 'symbols',
        title: 'Symbols',
        poolSize: 20,
        seen: 5,
        coverage: 0.25,
        statusCounts: { unseen: 15, lapsed: 0, mastered: 2, solid: 1, shaky: 2, learning: 0 },
        dueCount: 2,
      },
    ],
    pacing: { proposedWeeklyTarget: 25 },
    items: { 'q-1': { status: 'shaky', dueAt: null } },
    primaryAction: {
      kind: 'recommendation',
      actionId: 'start_mode:practice',
      actionType: 'start_mode',
      params: { mode: 'practice' },
      titleKey: 'recommendation.action.start_mode.practice.title',
      ctaKey: 'recommendation.action.start_mode.cta',
      snapshotId: 'snapshot-1',
      label: 'Start practice',
      variant: 'primary',
    },
    ...overrides,
  };
}

function renderPanel(overrides: Partial<Parameters<typeof RightPanel>[0]> = {}) {
  const onUpdateLearningGoals = vi.fn(async () => undefined);
  const props: Parameters<typeof RightPanel>[0] = {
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
    learningGoal: null,
    weeklyGradedAnswerTarget: null,
    onUpdateLearningGoals,
    ...overrides,
  };
  render(<RightPanel {...props} />);
  return { onUpdateLearningGoals };
}

function chooseFocus(name: string) {
  fireEvent.focus(screen.getByRole('combobox'));
  const option = screen.getByRole('option', { name });
  const button = option.querySelector('button');
  if (!button) throw new Error(`Option "${name}" has no button`);
  fireEvent.click(button);
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('RightPanel learning goals', () => {
  it('sends Question Bank selections to their persistence handlers', () => {
    const onTestVersionChange = vi.fn();
    const onIncludeEnglishSimulationChange = vi.fn();
    renderPanel({ onTestVersionChange, onIncludeEnglishSimulationChange });

    fireEvent.click(screen.getByRole('radio', { name: /2008/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Include reading and writing practice' }));

    expect(onTestVersionChange).toHaveBeenCalledWith('2008');
    expect(onIncludeEnglishSimulationChange).toHaveBeenCalledWith(true);
  });

  it('shows a Question Bank persistence error inline', () => {
    renderPanel({ questionBankPreferenceError: 'Question Bank settings could not be saved.' });

    expect(screen.getByRole('alert').textContent).toBe('Question Bank settings could not be saved.');
  });

  it('shows Learning Goals as its own section under the question bank', () => {
    renderPanel();

    // The question bank subsection is the toggle button; its legend shares the same text.
    const questionBank = screen.getByRole('button', { name: 'Question bank' });
    const goalsHeading = screen.getByRole('heading', { name: 'Learning Goals' });
    expect(
      questionBank.compareDocumentPosition(goalsHeading) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: /save/i })).toBeNull();
  });

  it('renames the mode section to Learning Modes', () => {
    renderPanel();

    expect(screen.getByText('Learning Modes')).toBeTruthy();
    expect(screen.queryByText('Simulation Modes')).toBeNull();
  });

  it('defaults the focus selector to All focus areas', () => {
    renderPanel();

    expect(screen.getByText('All focus areas')).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: 'Symbols' })).toBeNull();
  });

  it('auto-saves a selected focus category without a Save button', async () => {
    const { onUpdateLearningGoals } = renderPanel();

    chooseFocus('Symbols');

    await waitFor(
      () => expect(onUpdateLearningGoals).toHaveBeenCalledWith({ learning_goal: 'Symbols' }),
      { timeout: 2000 },
    );
  });

  it('stores the exact All focus areas sentinel when All is chosen again', async () => {
    const { onUpdateLearningGoals } = renderPanel({ learningGoal: 'Symbols' });

    chooseFocus('All focus areas');

    await waitFor(
      () => expect(onUpdateLearningGoals).toHaveBeenCalledWith({ learning_goal: 'All focus areas' }),
      { timeout: 2000 },
    );
  });

  it('auto-saves the weekly target without a Save button', async () => {
    const { onUpdateLearningGoals } = renderPanel();

    fireEvent.change(screen.getByRole('spinbutton', { name: 'Weekly graded-answer target' }), {
      target: { value: '20' },
    });

    await waitFor(
      () => expect(onUpdateLearningGoals).toHaveBeenCalledWith({
        learning_goal: 'All focus areas',
        weekly_graded_answer_target: 20,
      }),
      { timeout: 2000 },
    );
  });

  it('PLAN-REC-01 PR-02 L-20 pins the fixed weekly-target suggestion and the unset default', () => {
    const { onUpdateLearningGoals } = renderPanel();
    const input = screen.getByRole('spinbutton', { name: 'Weekly graded-answer target' }) as HTMLInputElement;

    expect(input.placeholder).toBe('For example, 20');
    expect(input.value).toBe('');
    expect(onUpdateLearningGoals).not.toHaveBeenCalled();
  });

  it('hides the whole Learning Goals section for the Standard Interview', () => {
    renderPanel({ simulationMode: 'standard' });

    expect(screen.queryByRole('heading', { name: 'Learning Goals' })).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Other focus' })).toBeNull();
    expect(screen.queryByRole('spinbutton', { name: 'Weekly graded-answer target' })).toBeNull();
    expect(screen.queryByRole('combobox')).toBeNull();
  });

  it('switches away from Standard Interview immediately without showing a pause dialog', () => {
    const onSimulationModeChange = vi.fn();
    renderPanel({
      simulationMode: 'standard',
      hasUnfinishedStandardInterview: true,
      onSimulationModeChange,
    });

    fireEvent.click(screen.getByRole('radio', { name: /Practice Mode/i }));

    expect(screen.queryByText(/Pause this Standard Interview/i)).toBeNull();
    expect(onSimulationModeChange).toHaveBeenCalledWith('practice');
  });

  it('lets the learner cancel the unfinished-interview choice without starting a session', () => {
    const onResumeStandardInterview = vi.fn();
    const onStartNewStandardInterview = vi.fn();
    renderPanel({
      hasUnfinishedStandardInterview: true,
      onResumeStandardInterview,
      onStartNewStandardInterview,
    });

    fireEvent.click(screen.getByRole('radio', { name: /Standard Interview/ }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onResumeStandardInterview).not.toHaveBeenCalled();
    expect(onStartNewStandardInterview).not.toHaveBeenCalled();
  });

  it('resumes an unfinished interview and closes the choice on success', async () => {
    const onResumeStandardInterview = vi.fn().mockResolvedValue(true);
    renderPanel({
      hasUnfinishedStandardInterview: true,
      onResumeStandardInterview,
    });

    fireEvent.click(screen.getByRole('radio', { name: /Standard Interview/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Resume interview' }));

    await waitFor(() => expect(onResumeStandardInterview).toHaveBeenCalledOnce());
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('requires an explicit start-new choice and shows an error when that action fails', async () => {
    const onStartNewStandardInterview = vi.fn().mockResolvedValue(false);
    renderPanel({
      hasUnfinishedStandardInterview: true,
      onStartNewStandardInterview,
    });

    fireEvent.click(screen.getByRole('radio', { name: /Standard Interview/ }));
    expect(onStartNewStandardInterview).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Start new' }));

    await waitFor(() => expect(onStartNewStandardInterview).toHaveBeenCalledOnce());
    expect(screen.getByRole('alert').textContent).toBe(
      "We couldn't update the interview. Your current mode and progress are unchanged. Please try again.",
    );
    expect(screen.getByRole('dialog')).toBeTruthy();
  });
});

describe('RightPanel recommendation progress', () => {
  it('D1 removes duplicate progress bars/coverage but keeps the recommended-action CTA', () => {
    const onApplyRecommendedAction = vi.fn();
    renderPanel({
      engineMode: 'on',
      recommendationPanel: makePanel(),
      currentItemId: 'q-1',
      onApplyRecommendedAction,
    });

    // Duplicate progress (coverage text, mastered count, category bars) is removed.
    expect(screen.queryByText('12 of 128 questions seen')).toBeNull();
    expect(screen.queryByText('8 mastered')).toBeNull();
    expect(screen.queryByText('5 of 20 seen')).toBeNull();
    // The removed category progress bars (labelled by category) are gone; the
    // profile editor's own "n of 4" progressbar is unrelated and stays.
    expect(screen.queryByRole('progressbar', { name: 'Symbols' })).toBeNull();
    // The primary recommended-action CTA still renders and works.
    const cta = screen.getByRole('button', { name: 'Start practice' });
    expect(cta).toBeTruthy();
    fireEvent.click(cta);
    expect(onApplyRecommendedAction).toHaveBeenCalledOnce();
    // Pacing-dependent weekly-target hint is kept (in Learning Goals).
    expect(screen.getByText('Suggested weekly target: 25')).toBeTruthy();
    expect(screen.queryByText(/readiness|probability|chance/i)).toBeNull();
  });

  it('PR-Ib leaves the weekly target unset and applies the server next step', () => {
    const onApplyRecommendedAction = vi.fn();
    const panel = makePanel();
    renderPanel({
      engineMode: 'on',
      recommendationPanel: panel,
      onApplyRecommendedAction,
    });

    const input = screen.getByRole('spinbutton', { name: 'Weekly graded-answer target' }) as HTMLInputElement;
    expect(input.value).toBe('');
    expect(input.placeholder).toBe('For example, 20');

    fireEvent.click(screen.getByRole('button', { name: 'Start practice' }));
    expect(onApplyRecommendedAction).toHaveBeenCalledWith(panel.primaryAction);
  });

  it('F-17 reads the current item chip from the plan', () => {
    renderPanel({
      engineMode: 'on',
      recommendationPanel: makePanel(),
      currentItemId: 'q-1',
    });

    expect(screen.getByText('Needs review')).toBeTruthy();
    expect(screen.queryByText('No graded attempts yet')).toBeNull();
  });

  it('F-17 shows no progress block when the engine is off', () => {
    renderPanel({
      engineMode: 'off',
      recommendationPanel: makePanel(),
      currentItemId: 'q-1',
    });

    expect(screen.queryByRole('heading', { name: 'Your progress' })).toBeNull();
    expect(screen.getByText('No graded attempts yet')).toBeTruthy();
  });
  it('D2 autosaves profile answers without a Save button', async () => {
    vi.useFakeTimers();
    const onUpdateLearnerProfile = vi.fn(async () => undefined);
    renderPanel({
      engineMode: 'on',
      recommendationPanel: makePanel(),
      learnerProfile: {
        learning_motivation: 'learn_civics',
        interview_timeframe: 'one_to_three_months',
        self_rated_civics: 'some',
        spoken_english_level: 'slow_simple',
        n400_filing_window: 'on_or_after_2025_10_20',
        age_residency_exception: 'none',
      },
      onUpdateLearnerProfile,
    });

    const heading = screen.getByRole('heading', { name: 'Learning profile' });
    expect(heading).toBeTruthy();
    // The global Save button is gone; each change autosaves.
    expect(screen.queryByRole('button', { name: 'Save profile' })).toBeNull();
    const profileSection = heading.closest('section')!;
    const radios = within(profileSection).getAllByRole('radio');
    fireEvent.click(radios[0]);
    await vi.advanceTimersByTimeAsync(400);
    expect(onUpdateLearnerProfile).toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('D2 shows a retry affordance when the profile autosave fails', async () => {
    vi.useFakeTimers();
    const onUpdateLearnerProfile = vi.fn(async () => { throw new Error('save failed'); });
    renderPanel({
      engineMode: 'on',
      recommendationPanel: makePanel(),
      learnerProfile: { learning_motivation: 'learn_civics' },
      onUpdateLearnerProfile,
    });

    const profileSection = screen.getByRole('heading', { name: 'Learning profile' }).closest('section')!;
    fireEvent.click(within(profileSection).getAllByRole('radio')[0]);
    await vi.advanceTimersByTimeAsync(400);
    const retry = screen.getByRole('button', { name: 'Retry' });
    expect(retry).toBeTruthy();
    fireEvent.click(retry);
    await vi.advanceTimersByTimeAsync(0);
    expect(onUpdateLearnerProfile).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });
});
