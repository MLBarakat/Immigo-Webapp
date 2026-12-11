// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import i18n from '../../i18n';
import type { RecommendationPlanResponse } from '../../services/apiClient';
import { WelcomeModal, type WelcomeModalProps, type WelcomeStep } from '../WelcomeModal';
import type { LearningGoalAnswers } from '../onboarding/optionConfig';

const ALL_ANSWERS: LearningGoalAnswers = {
  goal: 'pass_interview',
  timing: 'one_to_three_months',
  civics: 'some',
  english: 'conversational',
};

function planFor(mode: 'standard' | 'practice' | 'study'): RecommendationPlanResponse {
  return {
    engineMode: 'on',
    snapshotId: 'snapshot-1',
    plan: {
      engineVersion: 'reco-1.0.0',
      generatedAt: '2026-11-30T00:00:00.000Z',
      degraded: false,
      primary: {
        id: `start_mode:${mode}:all`,
        type: 'start_mode',
        params: { mode, allFocusAreas: true, focusCategoryIds: [], questionCount: 10 },
        titleKey: `recommendation.action.start_mode.${mode}.title`,
        ctaKey: 'recommendation.action.start_mode.cta',
        reasons: [{ code: 'TIMEFRAME_STEADY', params: { timeframe: 'one_to_three_months' } }],
        priority: 600,
        dismissible: true,
      },
    },
  } as unknown as RecommendationPlanResponse;
}

function makeProps(overrides: Partial<WelcomeModalProps> = {}): WelcomeModalProps {
  return {
    step: 'welcome',
    initialAnswers: {},
    plan: null,
    planLoading: false,
    planError: null,
    saving: false,
    saveError: null,
    profileSaveError: null,
    onStart: vi.fn(),
    onProfileAnswersChange: vi.fn(),
    onGoalContinue: vi.fn(),
    onGoalSkip: vi.fn(),
    onModeContinue: vi.fn(),
    onBack: vi.fn(),
    onSkip: vi.fn(),
    onRetry: vi.fn(),
    onRetryProfileSave: vi.fn(),
    onContinueAnyway: vi.fn(),
    ...overrides,
  };
}

function renderModal(step: WelcomeStep, overrides: Partial<WelcomeModalProps> = {}) {
  const props = makeProps({ step, ...overrides });
  const view = render(<WelcomeModal {...props} />);
  return { props, ...view };
}

function answerAllRequired() {
  fireEvent.click(screen.getByRole('radio', { name: 'Pass my upcoming interview' }));
  fireEvent.click(screen.getByRole('radio', { name: 'In 1–3 months' }));
  fireEvent.click(screen.getByRole('radio', { name: 'Some of them' }));
  fireEvent.click(screen.getByRole('radio', { name: 'I can hold a conversation' }));
}

beforeEach(() => {
  vi.useRealTimers();
});

afterEach(async () => {
  cleanup();
  document.body.style.overflow = '';
  await i18n.changeLanguage('en-US');
});

describe('WelcomeModal step 1: Welcome', () => {
  it('shows the agreed copy, one primary action and no close or skip control', () => {
    const { props } = renderModal('welcome');

    expect(screen.getByRole('heading', { name: 'Welcome to ImmiGO!' })).toBeTruthy();
    expect(screen.getByText('Prepare for your U.S. citizenship interview with an AI-powered coach.')).toBeTruthy();
    for (const benefit of ['Learn at your own pace', 'Get personalized feedback', 'Track your progress']) {
      expect(screen.getByText(benefit)).toBeTruthy();
    }
    expect(screen.getByText('You can change your preferences anytime.')).toBeTruthy();
    expect(screen.queryByText(/Step \d of 3/)).toBeNull();
    expect(screen.queryByRole('button', { name: /skip|close/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: "Let's get started" }));
    expect(props.onStart).toHaveBeenCalledOnce();
  });

  it('is a labelled modal dialog and locks page scroll until it unmounts', () => {
    const { unmount } = renderModal('welcome');

    const dialog = screen.getByRole('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    const labelledBy = dialog.getAttribute('aria-labelledby');
    expect(document.getElementById(labelledBy ?? '')?.textContent).toBe('Welcome to ImmiGO!');
    expect(document.body.style.overflow).toBe('hidden');

    unmount();
    expect(document.body.style.overflow).toBe('');
  });

  it('shows the hero and the wave on step 1 and only the wave afterwards, all decorative', () => {
    const { container, rerender, props } = renderModal('welcome');
    const decorative = () => Array.from(container.querySelectorAll('img[aria-hidden="true"]'));

    expect(decorative().some((img) => /hero/.test(img.getAttribute('src') ?? ''))).toBe(true);
    expect(decorative().some((img) => /wave/.test(img.getAttribute('src') ?? ''))).toBe(true);
    expect(decorative().every((img) => img.getAttribute('alt') === '')).toBe(true);

    rerender(<WelcomeModal {...props} step="goal" />);
    expect(decorative().some((img) => /hero/.test(img.getAttribute('src') ?? ''))).toBe(false);
    expect(decorative().some((img) => /wave/.test(img.getAttribute('src') ?? ''))).toBe(true);
  });

  it('keeps the brand wordmark left-to-right in Arabic while the dialog mirrors', async () => {
    await i18n.changeLanguage('ar-SA');
    const { container } = renderModal('welcome');

    expect(screen.getByRole('dialog').getAttribute('dir')).toBe('rtl');
    expect(container.querySelector('[dir="ltr"] img')).toBeTruthy();
  });
});

describe('WelcomeModal step 2: Learning Goal', () => {
  it('shows the header, the step pill and a working Back button', () => {
    const { props } = renderModal('goal');

    expect(screen.getByRole('heading', { name: 'Learning Goal' })).toBeTruthy();
    expect(screen.getByText('Step 2 of 3')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(props.onBack).toHaveBeenCalledOnce();
  });

  it('keeps Continue disabled until all four required answers exist', () => {
    renderModal('goal');
    const next = screen.getByRole('button', { name: 'Continue' }) as HTMLButtonElement;
    expect(next.disabled).toBe(true);

    fireEvent.click(screen.getByRole('radio', { name: 'Pass my upcoming interview' }));
    fireEvent.click(screen.getByRole('radio', { name: 'In 1–3 months' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Some of them' }));
    expect(next.disabled).toBe(true);

    fireEvent.click(screen.getByRole('radio', { name: 'I can hold a conversation' }));
    expect(next.disabled).toBe(false);
  });

  it('resumes saved answers instead of starting over', () => {
    renderModal('goal', { initialAnswers: ALL_ANSWERS });

    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('4');
    expect((screen.getByRole('button', { name: 'Continue' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('D2 regression: WelcomeModal keeps the default onboarding variant (intro + counter)', () => {
    renderModal('goal', { initialAnswers: ALL_ANSWERS });

    // The onboarding intro / "four quick questions" line and the progress counter
    // are present; the compact panel variant (which hides them) is NOT used here.
    expect(screen.getByText('Answer four quick questions so your plan starts in the right place.')).toBeTruthy();
    expect(screen.getByRole('progressbar')).toBeTruthy();
  });

  it('never loses an answer when taps arrive faster than the save delay, and saves once', () => {
    vi.useFakeTimers();
    const { props } = renderModal('goal');

    fireEvent.click(screen.getByRole('radio', { name: 'Pass my upcoming interview' }));
    fireEvent.click(screen.getByRole('radio', { name: 'In 1–3 months' }));
    expect(props.onProfileAnswersChange).not.toHaveBeenCalled();

    act(() => { vi.advanceTimersByTime(400); });
    expect(props.onProfileAnswersChange).toHaveBeenCalledOnce();
    expect(props.onProfileAnswersChange).toHaveBeenCalledWith({
      goal: 'pass_interview',
      timing: 'one_to_three_months',
    });
  });

  it('saves the latest answers immediately when the learner continues, then advances', () => {
    vi.useFakeTimers();
    const { props } = renderModal('goal');
    answerAllRequired();

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(props.onProfileAnswersChange).toHaveBeenCalledOnce();
    expect(props.onProfileAnswersChange).toHaveBeenCalledWith(ALL_ANSWERS);
    expect(props.onGoalContinue).toHaveBeenCalledOnce();
    act(() => { vi.advanceTimersByTime(1000); });
    expect(props.onProfileAnswersChange).toHaveBeenCalledOnce();
  });

  it('skipping cancels a pending save and moves on without a profile', () => {
    vi.useFakeTimers();
    const { props } = renderModal('goal');
    fireEvent.click(screen.getByRole('radio', { name: 'Pass my upcoming interview' }));

    fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }));
    act(() => { vi.advanceTimersByTime(1000); });

    expect(props.onGoalSkip).toHaveBeenCalledOnce();
    expect(props.onProfileAnswersChange).not.toHaveBeenCalled();
  });
});

describe('WelcomeModal step 3: Learning Mode', () => {
  it('shows the header, the pill and all three modes with their descriptions', () => {
    renderModal('mode', { initialAnswers: ALL_ANSWERS });

    expect(screen.getByRole('heading', { name: 'Choose Your Learning Mode' })).toBeTruthy();
    expect(screen.getByText('Step 3 of 3')).toBeTruthy();
    expect(screen.getByRole('radio', { name: /Interview Simulation/ })).toBeTruthy();
    expect(screen.getByRole('radio', { name: /Practice Mode/ })).toBeTruthy();
    expect(screen.getByRole('radio', { name: /Study Mode/ })).toBeTruthy();
    expect(screen.getByText('Practice at your own pace with hints, retries, and feedback.')).toBeTruthy();
    expect(screen.getByText('Officer-led, one question at a time. Feedback comes after.')).toBeTruthy();
  });

  it('preselects the server-recommended mode with the pill, and explains why', () => {
    renderModal('mode', { initialAnswers: ALL_ANSWERS, plan: planFor('practice') });

    expect(screen.getByRole('radio', { name: /Practice Mode/ }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('radio', { name: /Interview Simulation/ }).getAttribute('aria-checked')).toBe('false');
    expect(screen.getByText('Recommended for you')).toBeTruthy();
    expect(screen.getByText('Based on your answers')).toBeTruthy();
  });

  it('lets the learner override the recommendation and commits the chosen mode', () => {
    const { props } = renderModal('mode', { initialAnswers: ALL_ANSWERS, plan: planFor('practice') });

    fireEvent.click(screen.getByRole('radio', { name: /Interview Simulation/ }));
    expect(screen.getByRole('radio', { name: /Interview Simulation/ }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(props.onModeContinue).toHaveBeenCalledWith('standard');
  });

  it('commits the recommended mode when the learner just continues', () => {
    const { props } = renderModal('mode', { initialAnswers: ALL_ANSWERS, plan: planFor('study') });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(props.onModeContinue).toHaveBeenCalledWith('study');
  });

  it('invents no recommendation when the plan failed, and still lets the learner choose', () => {
    const { props } = renderModal('mode', {
      initialAnswers: ALL_ANSWERS,
      plan: planFor('practice'),
      planError: 'plan unavailable',
    });

    expect(screen.queryByText('Recommended for you')).toBeNull();
    expect(screen.getByRole('alert').textContent).toContain("couldn't load your plan");
    for (const radio of screen.getAllByRole('radio')) expect(radio.getAttribute('aria-checked')).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(props.onModeContinue).toHaveBeenCalledWith('standard');
  });

  it('waits for a loading plan, but never longer than 1.5 seconds', () => {
    vi.useFakeTimers();
    renderModal('mode', { initialAnswers: ALL_ANSWERS, planLoading: true });
    const next = screen.getByRole('button', { name: 'Continue' }) as HTMLButtonElement;

    expect(next.disabled).toBe(true);
    act(() => { vi.advanceTimersByTime(1500); });
    expect(next.disabled).toBe(false);
  });

  it('moves focus between modes with the arrow keys and Home/End', () => {
    renderModal('mode', { initialAnswers: ALL_ANSWERS });
    const [standard, practice, study] = screen.getAllByRole('radio');

    standard.focus();
    fireEvent.keyDown(standard, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(practice);
    fireEvent.keyDown(practice, { key: 'End' });
    expect(document.activeElement).toBe(study);
    fireEvent.keyDown(study, { key: 'Home' });
    expect(document.activeElement).toBe(standard);
  });

  it('offers a visible Skip for now', () => {
    const { props } = renderModal('mode', { initialAnswers: ALL_ANSWERS });
    fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }));
    expect(props.onSkip).toHaveBeenCalledOnce();
  });
});

describe('WelcomeModal Escape key', () => {
  it('skips on step 1 and goes back on steps 2 and 3', () => {
    const welcome = renderModal('welcome');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(welcome.props.onSkip).toHaveBeenCalledOnce();
    expect(welcome.props.onBack).not.toHaveBeenCalled();
    cleanup();

    for (const step of ['goal', 'mode'] as const) {
      const view = renderModal(step);
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(view.props.onBack).toHaveBeenCalledOnce();
      expect(view.props.onSkip).not.toHaveBeenCalled();
      cleanup();
    }
  });

  it('does nothing while a save is pending, so a skip cannot overwrite a choice', () => {
    const { props } = renderModal('welcome', { saving: true });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(props.onSkip).not.toHaveBeenCalled();
    expect(props.onBack).not.toHaveBeenCalled();
  });
});

describe('WelcomeModal saving and errors', () => {
  it('disables actions and announces progress while saving', () => {
    renderModal('goal', { initialAnswers: ALL_ANSWERS, saving: true });

    expect(screen.getByRole('status')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Continue' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Skip for now' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Back' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('offers Retry and Continue anyway when saving the mode choice fails', () => {
    const { props } = renderModal('mode', { initialAnswers: ALL_ANSWERS, saveError: 'boom' });

    expect(screen.getByRole('alert')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue anyway' }));
    expect(props.onRetry).toHaveBeenCalledOnce();
    expect(props.onContinueAnyway).toHaveBeenCalledOnce();
    expect(props.onRetryProfileSave).not.toHaveBeenCalled();
  });

  it('retries the answers save, and blocks Continue, when saving the answers fails', () => {
    const { props } = renderModal('goal', { initialAnswers: ALL_ANSWERS, profileSaveError: 'boom' });

    expect((screen.getByRole('button', { name: 'Continue' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(props.onRetryProfileSave).toHaveBeenCalledOnce();
    expect(props.onRetry).not.toHaveBeenCalled();
  });
});
