import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RightPanel } from '../RightPanel';
import { fetchQuestionMastery } from '../../services/liveProgressService';
import type { RecommendationPanelState } from '../../utils/recommendationActions';

vi.mock('../../services/liveProgressService', () => ({
  fetchQuestionMastery: vi.fn(),
}));

function makePanel(overrides: Partial<RecommendationPanelState> = {}): RecommendationPanelState {
  return {
    engineVersion: 'reco-1.0.0',
    generatedAt: '2026-11-29T00:00:00.000Z',
    degraded: false,
    snapshotId: 'snapshot-1',
    coverage: { seen: 12, mastered: 8, poolSize: 128 },
    categories: [
      { categoryId: 'symbols', title: 'Symbols', poolSize: 20, seen: 5, coverage: 0.25 },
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

    const questionBank = screen.getByText('Question bank');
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
});

describe('RightPanel recommendation progress', () => {
  it('PR-Ib renders server-owned progress facts with no readiness display', () => {
    vi.mocked(fetchQuestionMastery).mockResolvedValue(null);
    renderPanel({
      engineMode: 'on',
      recommendationPanel: makePanel(),
      userId: 'user-1',
      currentItemId: 'q-1',
    });

    expect(screen.getByRole('heading', { name: 'Your progress' })).toBeTruthy();
    expect(screen.getByText('12 of 128 questions seen')).toBeTruthy();
    expect(screen.getByText('8 mastered')).toBeTruthy();
    expect(screen.getByText('Symbols')).toBeTruthy();
    expect(screen.getByText('5 of 20 seen')).toBeTruthy();
    expect(screen.getByText('Suggested weekly target: 25')).toBeTruthy();
    expect(screen.queryByText(/readiness|probability|chance/i)).toBeNull();
    expect(screen.queryByText(/%/)).toBeNull();
    expect(fetchQuestionMastery).not.toHaveBeenCalled();
  });

  it('PR-Ib leaves the weekly target unset and applies the server next step', () => {
    vi.mocked(fetchQuestionMastery).mockResolvedValue(null);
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

  it('PR-Ib reads the current item chip from the plan, not the legacy mastery table', () => {
    vi.mocked(fetchQuestionMastery).mockResolvedValue(null);
    renderPanel({
      engineMode: 'on',
      recommendationPanel: makePanel(),
      userId: 'user-1',
      currentItemId: 'q-1',
    });

    expect(screen.getByText('Needs review')).toBeTruthy();
    expect(screen.queryByText('No graded attempts yet')).toBeNull();
    expect(fetchQuestionMastery).not.toHaveBeenCalled();
  });

  it('PR-Ib keeps the legacy mastery chip when the engine is not on', async () => {
    vi.mocked(fetchQuestionMastery).mockResolvedValue({
      attempts: 2,
      correctCount: 1,
      masteryPct: 50,
      mastered: false,
    });
    renderPanel({
      engineMode: 'shadow',
      recommendationPanel: makePanel(),
      userId: 'user-1',
      currentItemId: 'q-1',
    });

    expect(screen.queryByRole('heading', { name: 'Your progress' })).toBeNull();
    await waitFor(() => expect(screen.getByText('1 correct of 2 tries (50%)')).toBeTruthy());
    expect(fetchQuestionMastery).toHaveBeenCalledWith('user-1', 'q-1', '2020');
  });

  it('PR-Ib saves the existing LearningGoalStep answers as a learner profile', async () => {
    vi.mocked(fetchQuestionMastery).mockResolvedValue(null);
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

    expect(screen.getByRole('heading', { name: 'Your learning profile' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    await waitFor(() => expect(onUpdateLearnerProfile).toHaveBeenCalledWith({
      learning_motivation: 'learn_civics',
      interview_timeframe: 'one_to_three_months',
      self_rated_civics: 'some',
      spoken_english_level: 'slow_simple',
      n400_filing_window: 'on_or_after_2025_10_20',
      age_residency_exception: 'none',
    }));
  });
});
