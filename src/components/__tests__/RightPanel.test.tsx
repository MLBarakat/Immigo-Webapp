import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ComponentProps } from 'react';
import i18n from '../../i18n';
import { RightPanel as RightPanelBase } from '../RightPanel';
import { PanelLayoutTestProvider, ALL_PANELS_OPEN } from '../panels/__tests__/PanelLayoutTestProvider';
import type { RecommendationPanelState } from '../../utils/recommendationActions';
import { buildRecommendationSettingsPatch } from '../../utils/recommendationApply';
import type { RecommendationMessageAction } from '../../context/conversationContextTypes';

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
    secondaryActions: [],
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
  const view = render(<RightPanel {...props} />);
  return { onUpdateLearningGoals, rerender: view.rerender, props };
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
  vi.restoreAllMocks();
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

describe('RightPanel Learning Modes: Begin and removed blocks', () => {
  it('never shows a "Question mastery" block under Learning Modes', () => {
    renderPanel({ currentItemId: 'q-1', engineMode: 'on', recommendationPanel: makePanel() });
    expect(screen.queryByText(/question mastery/i)).toBeNull();
    expect(screen.queryByText(/no mastery yet/i)).toBeNull();
  });

  it('shows one Begin button per Learning Mode that starts exactly that mode', () => {
    const onBeginMode = vi.fn();
    renderPanel({ onBeginMode });

    for (const [id, label] of [
      ['standard', /Begin Interview Simulation/],
      ['practice', /Begin Practice Mode/],
      ['study', /Begin Study Mode/],
    ] as const) {
      fireEvent.click(screen.getByRole('button', { name: label }));
      expect(onBeginMode).toHaveBeenLastCalledWith(id);
    }
    expect(onBeginMode).toHaveBeenCalledTimes(3);
  });

  it('does not render Begin buttons when no start handler is wired', () => {
    renderPanel();
    expect(screen.queryByTestId('begin-mode-practice')).toBeNull();
  });

  it('asks Resume or Start new before beginning a Standard Interview that is paused', () => {
    const onBeginMode = vi.fn();
    renderPanel({ onBeginMode, hasUnfinishedStandardInterview: true });

    fireEvent.click(screen.getByTestId('begin-mode-standard'));
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(onBeginMode).not.toHaveBeenCalled();
  });

  it('does not re-ask when the Standard Interview is already the running activity', () => {
    const onBeginMode = vi.fn();
    renderPanel({ onBeginMode, hasUnfinishedStandardInterview: true, runningMode: 'standard' });

    fireEvent.click(screen.getByTestId('begin-mode-standard'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onBeginMode).toHaveBeenCalledWith('standard');
  });

  it('disables Begin while the interview lookup is unresolved', () => {
    const onBeginMode = vi.fn();
    renderPanel({ onBeginMode, isCheckingStandardInterview: true });
    fireEvent.click(screen.getByTestId('begin-mode-practice'));
    expect(onBeginMode).not.toHaveBeenCalled();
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

const weeklyExplain = {
  unseen: 35,
  weak: 40,
  due: 12,
  workload: 197,
  timeframe: 'one_to_three_months' as const,
  studyDays: 42,
  dailyTarget: 5,
  weeklyTarget: 25,
  usedDefault: false,
};

function makeSecondaryAction(actionId: string, titleKey: string): RecommendationMessageAction {
  return {
    kind: 'recommendation',
    actionId,
    actionType: 'start_mode',
    params: { mode: 'study' },
    titleKey,
    snapshotId: 'snapshot-1',
    label: titleKey,
    variant: 'secondary',
  };
}

describe('RightPanel recommended next step (R-3, R-4, R-5, R-6)', () => {
  it('renders the kicker, title, mode/focus/time chips and the one-line reason', () => {
    renderPanel({
      engineMode: 'on',
      recommendationPanel: makePanel({
        nextSet: { size: 8, kind: 'core', estMinutes: 6, reasons: [] },
      }),
    });

    const block = screen.getByTestId('recommended-next-step');
    expect(block.textContent).toContain('Your next step');
    expect(within(block).getByTestId('recommendation-mode').textContent).toBe('Practice');
    expect(
      within(block).getAllByTestId('recommendation-focus-chip').map((chip) => chip.textContent),
    ).toEqual(['Symbols']);
    expect(within(block).getByTestId('recommendation-time').textContent).toBe('~6 min');
    expect(within(block).getByTestId('recommendation-reason').textContent).toBe(
      'You told us civics is new for you.',
    );
    expect(within(block).queryByText(/chance|readiness|probability/i)).toBeNull();
  });

  it('renders the first reason as one line and at most two more as chips', () => {
    const panel = makePanel();
    const primaryAction = panel.primaryAction
      ? {
          ...panel.primaryAction,
          reasons: [
            { code: 'PROFILE_NEW_TO_CIVICS', params: {} },
            { code: 'ITEMS_DUE', params: { count: 9 } },
            { code: 'COVERAGE_LOW', params: { seen: 12, poolSize: 128 } },
            { code: 'GOAL_LEARN', params: {} },
          ],
        }
      : null;
    renderPanel({ engineMode: 'on', recommendationPanel: { ...panel, primaryAction } });

    expect(screen.getByTestId('recommendation-reason').textContent).toBe(
      'You told us civics is new for you.',
    );
    expect(screen.getByText('9 questions are due for review.')).toBeTruthy();
    expect(screen.getByText('You have seen 12 of 128 questions.')).toBeTruthy();
    expect(screen.queryByText('Your goal is to learn the civics questions.')).toBeNull();
  });

  it('never shows readiness wording even when a plan still carries a READINESS_* reason (D-02, R-5)', () => {
    const panel = makePanel();
    const primaryAction: RecommendationMessageAction = {
      ...panel.primaryAction!,
      reasons: [
        { code: 'READINESS_BUILDING', params: {} },
        { code: 'ITEMS_DUE', params: { count: 9 } },
        { code: 'READINESS_READY', params: {} },
      ],
    };
    renderPanel({ engineMode: 'on', recommendationPanel: { ...panel, primaryAction } });

    expect(screen.getByTestId('recommendation-reason').textContent).toBe(
      '9 questions are due for review.',
    );
    expect(screen.queryByText(/readiness/i)).toBeNull();
  });

  it('keeps the "Saved when you start" rows equal to the settings PATCH (R-3)', () => {
    const panel = makePanel();
    const primaryAction: RecommendationMessageAction = {
      ...panel.primaryAction!,
      params: { mode: 'study', focusCategoryIds: ['symbols'], allFocusAreas: false },
    };
    renderPanel({
      engineMode: 'on',
      recommendationPanel: {
        ...panel,
        primaryAction,
        nextSet: { size: 8, kind: 'core', estMinutes: 6, reasons: [] },
      },
    });

    const expectedPatch = buildRecommendationSettingsPatch(
      primaryAction,
      {
        preferred_mode: 'practice',
        learning_goal: null,
        include_english_simulation: false,
        weekly_graded_answer_target: null,
      },
      '2020',
    );
    expect(expectedPatch).toEqual({ preferred_mode: 'study', learning_goal: 'Symbols' });

    const preview = screen.getByTestId('recommendation-preview');
    expect(preview.getAttribute('data-preview-keys')).toBe(
      Object.keys(expectedPatch).sort().join(','),
    );
    const patchedRows = Array.from(preview.querySelectorAll('[data-setting]'))
      .map((row) => row.getAttribute('data-setting'))
      .filter((key): key is string => key !== null && key !== 'set_size')
      .sort();
    expect(patchedRows).toEqual(Object.keys(expectedPatch).sort());
    expect(preview.querySelector('[data-setting="weekly_graded_answer_target"]')).toBeNull();

    const setSizeRow = preview.querySelector('[data-setting="set_size"]');
    expect(setSizeRow?.getAttribute('data-preview-source')).toBe('nextSet');
    expect(setSizeRow?.textContent).toContain('8 questions');
  });

  it('shows the weekly-target row only when the target changes', () => {
    const panel = makePanel();
    const primaryAction: RecommendationMessageAction = {
      ...panel.primaryAction!,
      actionId: 'set_weekly_target:30',
      actionType: 'set_weekly_target',
      params: { suggestedWeeklyTarget: 30 },
      ctaKey: 'workspace.cards.continue',
    };
    renderPanel({
      engineMode: 'on',
      recommendationPanel: { ...panel, primaryAction },
      weeklyGradedAnswerTarget: 20,
    });

    const preview = screen.getByTestId('recommendation-preview');
    expect(preview.getAttribute('data-preview-keys')).toBe('weekly_graded_answer_target');
    const weeklyRow = preview.querySelector('[data-setting="weekly_graded_answer_target"]');
    expect(weeklyRow?.querySelector('dt')?.textContent).toBe('Weekly goal');
    expect(weeklyRow?.querySelector('dd')?.textContent).toBe('30 a week');

    cleanup();
    renderPanel({
      engineMode: 'on',
      recommendationPanel: { ...panel, primaryAction },
      weeklyGradedAnswerTarget: 30,
    });
    expect(
      screen
        .getByTestId('recommendation-preview')
        .querySelector('[data-setting="weekly_graded_answer_target"]'),
    ).toBeNull();
  });

  it('calls the accept handler and starts once on double click', async () => {
    let resolve!: (value: 'started') => void;
    const onAcceptRecommendedAction = vi.fn(() => new Promise<'started'>((r) => { resolve = r; }));
    renderPanel({ engineMode: 'on', recommendationPanel: makePanel(), onAcceptRecommendedAction });

    const cta = screen.getByRole('button', { name: 'Start practice' });
    fireEvent.click(cta);
    fireEvent.click(cta);
    // Disabled while the first start is pending, with a spinner and busy label.
    expect((cta as HTMLButtonElement).disabled).toBe(true);
    expect(cta.textContent).toContain('Starting…');
    expect(cta.querySelector('.animate-spin')).toBeTruthy();
    resolve('started');
    await waitFor(() => expect(onAcceptRecommendedAction).toHaveBeenCalledOnce());
  });

  it('surfaces a stale plan without starting', async () => {
    const onAcceptRecommendedAction = vi.fn(async () => 'stale' as const);
    renderPanel({ engineMode: 'on', recommendationPanel: makePanel(), onAcceptRecommendedAction });
    fireEvent.click(screen.getByRole('button', { name: 'Start practice' }));
    expect(await screen.findByText(/Your plan just updated/i)).toBeTruthy();
  });

  it('surfaces a failed save without claiming a start', async () => {
    const onAcceptRecommendedAction = vi.fn(async () => 'save_failed' as const);
    renderPanel({ engineMode: 'on', recommendationPanel: makePanel(), onAcceptRecommendedAction });
    fireEvent.click(screen.getByRole('button', { name: 'Start practice' }));
    expect(await screen.findByText(/couldn't save your goals/i)).toBeTruthy();
  });

  it('offers Retry when the save succeeded but the start failed', async () => {
    const onAcceptRecommendedAction = vi.fn(async () => 'start_failed' as const);
    renderPanel({ engineMode: 'on', recommendationPanel: makePanel(), onAcceptRecommendedAction });
    fireEvent.click(screen.getByRole('button', { name: 'Start practice' }));
    const retry = (await screen.findByText(/Retry/i)).closest('button');
    expect(retry).toBeTruthy();
    fireEvent.click(retry!);
    expect(onAcceptRecommendedAction).toHaveBeenCalledTimes(2);
  });

  it('renders at most two Or rows, each 44px and keyboard reachable (R-6)', async () => {
    const secondaryActions = [
      makeSecondaryAction('secondary-a', 'workspace.cards.chooseStudy'),
      makeSecondaryAction('secondary-b', 'workspace.cards.chooseInterview'),
      makeSecondaryAction('secondary-c', 'workspace.cards.choosePractice'),
    ];
    const onAcceptRecommendedAction = vi.fn(async () => 'started' as const);
    renderPanel({
      engineMode: 'on',
      recommendationPanel: makePanel({ secondaryActions }),
      onAcceptRecommendedAction,
    });

    const rows = screen.getAllByTestId('recommendation-secondary');
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row.className).toContain('min-h-11');
      expect((row as HTMLButtonElement).disabled).toBe(false);
      expect(row.tabIndex).toBe(0);
    }

    fireEvent.click(rows[1]);
    await waitFor(() =>
      expect(onAcceptRecommendedAction).toHaveBeenCalledWith(secondaryActions[1]),
    );
  });

  it('renders the weekly education from pacing.explain and never recomputes (R-4)', () => {
    renderPanel({
      engineMode: 'on',
      recommendationPanel: makePanel({
        pacing: { proposedWeeklyTarget: 25, explain: weeklyExplain },
        nextSet: { size: 8, kind: 'core', estMinutes: 6, reasons: [] },
        todayProgress: { answeredToday: 8, budget: 14 },
      }),
    });

    expect(screen.getByText('Suggested: 25 a week')).toBeTruthy();
    expect(screen.getByTestId('weekly-goal-why').textContent).toBe(
      'About 5 a day, 5 days a week: it spreads the 197 answers you still have to work through across the time before your interview.',
    );
    expect(screen.getByTestId('weekly-goal-today').textContent).toBe(
      'Today: 8 of 14 — about 2 short sets',
    );

    const how = screen.getByTestId('weekly-goal-how') as HTMLDetailsElement;
    expect(how.open).toBe(false);
    expect(within(how).getAllByRole('listitem')).toHaveLength(3);
    expect(within(how).getByText('What is left to learn')).toBeTruthy();
    expect(within(how).getByText(/35 new, 40 shaky or still learning, 12 due/)).toBeTruthy();
    expect(within(how).getByText(/In 1–3 months \(from your learning profile\) → about 42 study days/)).toBeTruthy();
    expect(within(how).getByText(/197 ÷ 42 ≈ 5 a day → 25 a week/)).toBeTruthy();
    expect(within(how).getByText(/Updated after every activity/)).toBeTruthy();
  });

  it('explains the default target when pacing.explain used the default (R-4)', () => {
    renderPanel({
      engineMode: 'on',
      recommendationPanel: makePanel({
        pacing: {
          proposedWeeklyTarget: 20,
          explain: {
            unseen: 0,
            weak: 0,
            due: 0,
            workload: 0,
            timeframe: null,
            studyDays: null,
            dailyTarget: null,
            weeklyTarget: 20,
            usedDefault: true,
          },
        },
      }),
    });

    expect(screen.getByText('Suggested: 20 a week')).toBeTruthy();
    expect(screen.getByTestId('weekly-goal-why').textContent).toBe(
      'You are starting at 20 a week. Add your interview window to your profile to tailor this.',
    );
    const how = screen.getByTestId('weekly-goal-how');
    expect(within(how).getByText(/Add your interview timing to your profile/)).toBeTruthy();
    expect(within(how).queryByText('Your pace')).toBeNull();
  });

  it('falls back to one line when pacing.explain is absent (R-4)', () => {
    renderPanel({ engineMode: 'on', recommendationPanel: makePanel() });

    expect(screen.getByText('Recommended for you: 25')).toBeTruthy();
    expect(screen.queryByTestId('weekly-goal-how')).toBeNull();
  });

  it('never renders readiness, urgency, probability or projection copy in any locale (R-5)', async () => {
    renderPanel({
      engineMode: 'on',
      recommendationPanel: makePanel({
        pacing: {
          proposedWeeklyTarget: 20,
          explain: {
            unseen: 0,
            weak: 0,
            due: 0,
            workload: 0,
            timeframe: null,
            studyDays: null,
            dailyTarget: null,
            weeklyTarget: 20,
            usedDefault: true,
          },
        },
        todayProgress: { answeredToday: 0, budget: 20 },
      }),
    });

    const forbidden = [
      /urgency|probabilit|readiness|project(ed|ion)|days? to ready|ready in/i,
      /urgencia|probabilidad|preparaci[oó]n|proyecci[oó]n|listo en|d[ií]as para/i,
      /urgence|probabilit[ée]|pr[ée]paration|projection|pr[êe]t dans|jours avant/i,
      /عاجل|احتمال|الاستعداد|جاهز خلال|أيام حتى/i,
    ];
    const locales = ['en-US', 'es-ES', 'fr-FR', 'ar-SA'];

    for (const [index, locale] of locales.entries()) {
      await act(async () => {
        await i18n.changeLanguage(locale);
      });
      const text = `${screen.getByTestId('recommended-next-step').textContent ?? ''} ${
        screen.getByTestId('weekly-goal-education').textContent ?? ''
      }`;
      expect(text).not.toMatch(forbidden[index]);
    }
  });

  it('hides the section when the engine is off', () => {
    renderPanel({ engineMode: 'off', recommendationPanel: makePanel() });
    expect(screen.queryByTestId('recommended-next-step')).toBeNull();
  });

  it('keeps the next-step area with a labelled skeleton while the first plan loads, then swaps in the card', () => {
    const { rerender, props } = renderPanel({ engineMode: 'off', recommendationPanel: null, recommendationLoading: true });
    const skeleton = screen.getByTestId('recommendation-skeleton');
    expect(skeleton.getAttribute('role')).toBe('status');
    expect(skeleton.getAttribute('aria-busy')).toBe('true');
    expect(skeleton.getAttribute('aria-label')).toMatch(/loading/i);
    expect(screen.queryByTestId('recommended-next-step')).toBeNull();

    rerender(<RightPanel {...props} engineMode="on" recommendationPanel={makePanel()} recommendationLoading={false} />);
    expect(screen.queryByTestId('recommendation-skeleton')).toBeNull();
    expect(screen.getByTestId('recommended-next-step')).toBeTruthy();
  });

  it('shows no skeleton once loading has finished without a plan', () => {
    renderPanel({ engineMode: 'off', recommendationPanel: null, recommendationLoading: false });
    expect(screen.queryByTestId('recommendation-skeleton')).toBeNull();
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

describe('RightPanel collapsed clear confirmation', () => {
  it('expands the panel and shows the inline clear confirmation instead of window.confirm', () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const onToggleCollapse = vi.fn();
    const onClearSession = vi.fn();
    const { rerender, props } = renderPanel({
      isCollapsed: true,
      onToggleCollapse,
      onClearSession,
      conversationLength: 2,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Clear Conversation' }));
    expect(onToggleCollapse).toHaveBeenCalledTimes(1);
    expect(onClearSession).not.toHaveBeenCalled();
    expect(confirmSpy).not.toHaveBeenCalled();

    rerender(<RightPanel {...props} isCollapsed={false} />);
    expect(screen.getByText('Clear this conversation?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Yes, clear' }));
    expect(onClearSession).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Clear this conversation?')).toBeNull();
  });

  it('cancels the expanded confirmation and returns focus to Clear', () => {
    const onClearSession = vi.fn();
    const { rerender, props } = renderPanel({
      isCollapsed: true,
      onClearSession,
      conversationLength: 2,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Clear Conversation' }));
    rerender(<RightPanel {...props} isCollapsed={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(onClearSession).not.toHaveBeenCalled();
    expect(screen.queryByText('Clear this conversation?')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Clear Conversation' }));
  });
});
