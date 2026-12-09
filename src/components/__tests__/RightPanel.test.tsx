import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ComponentProps } from 'react';
import i18n from '../../i18n';
import { RightPanel as RightPanelBase } from '../RightPanel';
import { PanelLayoutTestProvider, ALL_PANELS_OPEN } from '../panels/__tests__/PanelLayoutTestProvider';
import type { RecommendationPanelState } from '../../utils/recommendationActions';

const RightPanel = (props: ComponentProps<typeof RightPanelBase>) => (
  <PanelLayoutTestProvider overrides={ALL_PANELS_OPEN}><RightPanelBase {...props} /></PanelLayoutTestProvider>
);

beforeEach(async () => {
  await i18n.changeLanguage('en-US');
});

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
      params: { mode: 'practice', focusCategoryIds: ['symbols'], allFocusAreas: false },
      titleKey: 'recommendation.action.start_mode.practice.title',
      ctaKey: 'recommendation.action.start_mode.cta',
      reasons: [{ code: 'PROFILE_NEW_TO_CIVICS', params: {} }],
      snapshotId: 'snapshot-1',
      label: 'Start',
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

describe('RightPanel Learning Modes (T1.7)', () => {
  it('renders "How do you want to learn?" and "Question Bank" subsections', () => {
    renderPanel();
    expect(screen.getByTestId('panel-subsection-right.learnHow')).toBeTruthy();
    expect(screen.getByTestId('panel-subsection-right.questionBank')).toBeTruthy();
    expect(screen.getByText('How do you want to learn?')).toBeTruthy();
  });

  it('sends Question Bank selections to their persistence handlers', () => {
    const onTestVersionChange = vi.fn();
    const onIncludeEnglishSimulationChange = vi.fn();
    renderPanel({ onTestVersionChange, onIncludeEnglishSimulationChange });

    fireEvent.click(screen.getByRole('radio', { name: /2008/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Include reading and writing practice' }));

    expect(onTestVersionChange).toHaveBeenCalledWith('2008');
    expect(onIncludeEnglishSimulationChange).toHaveBeenCalledWith(true);
  });

  it('keeps the unfinished-interview decision flow', () => {
    const onResumeStandardInterview = vi.fn();
    renderPanel({ hasUnfinishedStandardInterview: true, onResumeStandardInterview });

    fireEvent.click(screen.getByRole('radio', { name: /Interview Simulation/ }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onResumeStandardInterview).not.toHaveBeenCalled();
  });

  it('switches mode immediately when there is no unfinished simulation', () => {
    const onSimulationModeChange = vi.fn();
    renderPanel({ simulationMode: 'standard', onSimulationModeChange });
    fireEvent.click(screen.getByRole('radio', { name: /Practice Mode/ }));
    expect(onSimulationModeChange).toHaveBeenCalledWith('practice');
  });
});

describe('RightPanel Learning Goals (T1.18)', () => {
  it('shows Focus Areas and Weekly Learning Goal subsections without auto-save copy', () => {
    renderPanel();
    expect(screen.getByTestId('panel-subsection-right.focusAreas')).toBeTruthy();
    expect(screen.getByTestId('panel-subsection-right.weeklyGoal')).toBeTruthy();
    expect(screen.getByText('Pick up to three focus areas.')).toBeTruthy();
    expect(screen.queryByText(/Saved automatically/i)).toBeNull();
    expect(screen.queryByText(/Suggested weekly target/i)).toBeNull();
  });

  it('defaults the focus selector to All focus areas', () => {
    renderPanel();
    expect(screen.getByText('All focus areas')).toBeTruthy();
  });

  it('auto-saves a selected focus category', async () => {
    const { onUpdateLearningGoals } = renderPanel();
    chooseFocus('Symbols');
    await waitFor(
      () => expect(onUpdateLearningGoals).toHaveBeenCalledWith({ learning_goal: 'Symbols' }),
      { timeout: 2000 },
    );
  });

  it('saves the weekly target on blur, not while typing', async () => {
    const { onUpdateLearningGoals } = renderPanel();
    const input = screen.getByRole('spinbutton', { name: 'Questions per week' });
    fireEvent.change(input, { target: { value: '20' } });
    expect(onUpdateLearningGoals).not.toHaveBeenCalledWith(
      expect.objectContaining({ weekly_graded_answer_target: 20 }),
    );
    fireEvent.blur(input);
    await waitFor(() =>
      expect(onUpdateLearningGoals).toHaveBeenCalledWith({ weekly_graded_answer_target: 20 }),
    );
  });

  it('restores the stored value when the input is cleared, never saving empty', async () => {
    const { onUpdateLearningGoals } = renderPanel({ weeklyGradedAnswerTarget: 30 });
    const input = screen.getByRole('spinbutton', { name: 'Questions per week' }) as HTMLInputElement;
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.blur(input);
    expect(input.value).toBe('30');
    expect(onUpdateLearningGoals).not.toHaveBeenCalledWith(
      expect.objectContaining({ weekly_graded_answer_target: null }),
    );
  });

  it('shows the recommended value as a placeholder until one is saved', () => {
    renderPanel({
      engineMode: 'on',
      recommendationPanel: makePanel(),
      learnerProfile: { interview_timeframe: 'one_to_three_months' },
      weeklyGradedAnswerTarget: null,
    });
    const input = screen.getByRole('spinbutton', { name: 'Questions per week' }) as HTMLInputElement;
    expect(input.value).toBe('');
    expect(input.placeholder).toBe('25');
    expect(screen.getByText('Recommended for you: 25')).toBeTruthy();
  });

  it('initializes the weekly goal once when it is null and the timeframe is answered', async () => {
    const onInitializeWeeklyGoal = vi.fn(async () => undefined);
    renderPanel({
      engineMode: 'on',
      recommendationPanel: makePanel(),
      learnerProfile: { interview_timeframe: 'one_to_three_months' },
      weeklyGradedAnswerTarget: null,
      userId: 'user-1',
      onInitializeWeeklyGoal,
    });
    await waitFor(() => expect(onInitializeWeeklyGoal).toHaveBeenCalledWith(25));
    expect(onInitializeWeeklyGoal).toHaveBeenCalledOnce();
  });

  it('never initializes when a target exists or the timeframe is unanswered', () => {
    const onInitializeWeeklyGoal = vi.fn(async () => undefined);
    renderPanel({
      engineMode: 'on',
      recommendationPanel: makePanel(),
      learnerProfile: { interview_timeframe: 'one_to_three_months' },
      weeklyGradedAnswerTarget: 40,
      userId: 'user-1',
      onInitializeWeeklyGoal,
    });
    expect(onInitializeWeeklyGoal).not.toHaveBeenCalled();
  });

  it('hides the whole Learning Goals section for the Interview Simulation', () => {
    renderPanel({ simulationMode: 'standard' });
    expect(screen.queryByRole('heading', { name: 'Learning Goals' })).toBeNull();
    expect(screen.queryByRole('spinbutton', { name: 'Questions per week' })).toBeNull();
    expect(screen.queryByRole('combobox')).toBeNull();
  });
});

describe('RightPanel recommended next step (T1.8, T1.9)', () => {
  it('shows the real title, mode, focus names and collapsed reasons', () => {
    renderPanel({ engineMode: 'on', recommendationPanel: makePanel() });

    const block = screen.getByTestId('recommended-next-step');
    expect(block.textContent).toContain('Practice');
    expect(within(block).getByTestId('recommendation-focus').textContent).toBe('Symbols');
    expect(within(block).getByRole('button', { name: 'Start' })).toBeTruthy();
    const details = within(block).getByText('Why this recommendation?').closest('details')!;
    expect(details.open).toBe(false);
    expect(within(block).queryByText(/chance|readiness|probability/i)).toBeNull();
  });

  it('falls back to All focus areas when the action carries no focus', () => {
    const panel = makePanel();
    renderPanel({
      engineMode: 'on',
      recommendationPanel: {
        ...panel,
        primaryAction: panel.primaryAction
          ? { ...panel.primaryAction, params: { mode: 'practice', allFocusAreas: true } }
          : null,
      },
    });
    expect(screen.getByTestId('recommendation-focus').textContent).toBe('All focus areas');
  });

  it('calls the accept handler and starts once on double click', async () => {
    let resolve!: (value: 'started') => void;
    const onAcceptRecommendedAction = vi.fn(() => new Promise<'started'>((r) => { resolve = r; }));
    renderPanel({ engineMode: 'on', recommendationPanel: makePanel(), onAcceptRecommendedAction });

    const cta = screen.getByRole('button', { name: 'Start' });
    fireEvent.click(cta);
    fireEvent.click(cta);
    // Disabled while the first start is pending.
    expect((cta as HTMLButtonElement).disabled).toBe(true);
    resolve('started');
    await waitFor(() => expect(onAcceptRecommendedAction).toHaveBeenCalledOnce());
  });

  it('surfaces a stale plan without starting', async () => {
    const onAcceptRecommendedAction = vi.fn(async () => 'stale' as const);
    renderPanel({ engineMode: 'on', recommendationPanel: makePanel(), onAcceptRecommendedAction });
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(await screen.findByText(/Your plan just updated/i)).toBeTruthy();
  });

  it('surfaces a failed save without claiming a start', async () => {
    const onAcceptRecommendedAction = vi.fn(async () => 'save_failed' as const);
    renderPanel({ engineMode: 'on', recommendationPanel: makePanel(), onAcceptRecommendedAction });
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(await screen.findByText(/couldn't save your goals/i)).toBeTruthy();
  });

  it('offers Retry when the save succeeded but the start failed', async () => {
    const onAcceptRecommendedAction = vi.fn(async () => 'start_failed' as const);
    renderPanel({ engineMode: 'on', recommendationPanel: makePanel(), onAcceptRecommendedAction });
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    const retry = (await screen.findByText(/Retry/i)).closest('button');
    expect(retry).toBeTruthy();
    fireEvent.click(retry!);
    expect(onAcceptRecommendedAction).toHaveBeenCalledTimes(2);
  });

  it('hides the section when the engine is off', () => {
    renderPanel({ engineMode: 'off', recommendationPanel: makePanel() });
    expect(screen.queryByTestId('recommended-next-step')).toBeNull();
  });
});

describe('RightPanel learning profile (T1.17)', () => {
  const profile = {
    learning_motivation: 'learn_civics' as const,
    interview_timeframe: 'one_to_three_months' as const,
    self_rated_civics: 'some' as const,
    spoken_english_level: 'slow_simple' as const,
    n400_filing_window: 'on_or_after_2025_10_20' as const,
    age_residency_exception: 'none' as const,
  };

  it('shows collapsed answers with Edit and no question boxes', () => {
    renderPanel({ engineMode: 'on', recommendationPanel: makePanel(), learnerProfile: profile });
    const section = screen.getByTestId('learning-profile');
    expect(within(section).getAllByRole('button', { name: 'Edit' })).toHaveLength(6);
    expect(within(section).queryAllByRole('radio')).toHaveLength(0);
  });

  it('opens one question at a time', () => {
    renderPanel({ engineMode: 'on', recommendationPanel: makePanel(), learnerProfile: profile });
    const edits = screen.getAllByRole('button', { name: 'Edit' });
    fireEvent.click(edits[0]);
    expect(screen.getByRole('radiogroup')).toBeTruthy();
    fireEvent.click(edits[1]);
    expect(screen.getAllByRole('radiogroup')).toHaveLength(1);
  });

  it('saves one field on selection and collapses immediately', async () => {
    const onUpdateLearnerProfile = vi.fn(async () => undefined);
    renderPanel({
      engineMode: 'on',
      recommendationPanel: makePanel(),
      learnerProfile: profile,
      onUpdateLearnerProfile,
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Edit' })[0]);
    const radios = within(screen.getByRole('radiogroup')).getAllByRole('radio');
    fireEvent.click(radios[2]);

    await waitFor(() =>
      expect(onUpdateLearnerProfile).toHaveBeenCalledWith({ learning_motivation: 'practice_english' }),
    );
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });

  it('keeps the question open with an error when the save fails', async () => {
    const onUpdateLearnerProfile = vi.fn(async () => { throw new Error('save failed'); });
    renderPanel({
      engineMode: 'on',
      recommendationPanel: makePanel(),
      learnerProfile: profile,
      onUpdateLearnerProfile,
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Edit' })[0]);
    fireEvent.click(within(screen.getByRole('radiogroup')).getAllByRole('radio')[0]);

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('radiogroup')).toBeTruthy();
  });
});
