import { useState } from 'react';
import { act, render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { WelcomeModal, type WelcomeModalProps } from '../WelcomeModal';
import type { RecommendationPlanResponse } from '../../services/apiClient';

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  document.body.style.overflow = '';
});

function makeProps() {
  return {
    userName: 'Alex',
    onClose: vi.fn(),
    onStart: vi.fn(),
    onBack: vi.fn(),
    onSelectMode: vi.fn(),
    onSkip: vi.fn(),
    onRetry: vi.fn(),
    onContinueAnyway: vi.fn(),
  };
}

/** Mirrors App's controlled wizard state so tests exercise real transitions. */
function Harness(props: WelcomeModalProps & { startStep?: 'welcome' | 'goal' | 'mode' }) {
  const { startStep, initialStep, ...modalProps } = props;
  const [step, setStep] = useState<'welcome' | 'goal' | 'mode'>(initialStep ?? startStep ?? 'welcome');
  return (
    <WelcomeModal
      {...modalProps}
      initialStep={step}
      onStart={() => {
        modalProps.onStart?.();
        setStep(modalProps.engineMode === 'on' ? 'goal' : 'mode');
      }}
      onContinue={() => {
        modalProps.onContinue?.();
        if (step === 'goal') setStep('mode');
      }}
      onBack={() => {
        modalProps.onBack?.();
        setStep(step === 'mode' && modalProps.engineMode === 'on' ? 'goal' : 'welcome');
      }}
    />
  );
}

describe('WelcomeModal Component', () => {
  it('renders the Welcome step with title, subtitle, benefits, and primary/skip actions', () => {
    render(<Harness {...makeProps()} />);

    expect(screen.getByText('Welcome to ImmiGO')).toBeTruthy();
    expect(screen.getByText('Welcome, Alex')).toBeTruthy();
    expect(screen.getByText('Practice for your U.S. citizenship interview with an AI coach.')).toBeTruthy();
    expect(screen.getByText('Practice out loud or by typing')).toBeTruthy();
    expect(screen.getByText('Instant feedback')).toBeTruthy();
    expect(screen.getByText("Track what you've mastered")).toBeTruthy();
    expect(screen.getByRole('button', { name: /let's get started/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /skip for now/i })).toBeTruthy();
    expect(screen.getByText('Step 1 of 2')).toBeTruthy();
  });

  it('renders the ImmiGO logo and both decorative background layers', () => {
    render(<Harness {...makeProps()} />);

    const hiddenImages = screen.getAllByAltText('');
    expect(hiddenImages).toHaveLength(3);
    expect(hiddenImages.every((img) => img.getAttribute('aria-hidden') === 'true')).toBe(true);
  });

  it('advances to the Learning Mode step on "Let\'s get started"', () => {
    const props = makeProps();
    render(<Harness {...props} />);

    fireEvent.click(screen.getByRole('button', { name: /let's get started/i }));

    expect(props.onStart).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Choose your Learning Mode')).toBeTruthy();
    expect(screen.getByText('Step 2 of 2')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /let's get started/i })).toBeNull();
  });

  it('renders all three mode cards with exact labels and a Default badge on Standard', () => {
    render(<Harness {...makeProps()} />);

    fireEvent.click(screen.getByRole('button', { name: /let's get started/i }));

    expect(screen.getByRole('radio', { name: /standard interview/i })).toBeTruthy();
    expect(screen.getByRole('radio', { name: /practice mode/i })).toBeTruthy();
    expect(screen.getByRole('radio', { name: /study mode/i })).toBeTruthy();
    expect(screen.getByText('Default')).toBeTruthy();
  });

  it('selecting a mode calls onSelectMode with the right value and does not close', () => {
    const props = makeProps();
    render(<Harness {...props} />);

    fireEvent.click(screen.getByRole('button', { name: /let's get started/i }));
    fireEvent.click(screen.getByRole('radio', { name: /study mode/i }));

    expect(props.onSelectMode).toHaveBeenCalledWith('study');
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it('supports initialStep="mode" to resume directly on the mode step', () => {
    const props = makeProps();
    render(<Harness {...props} startStep="mode" />);

    expect(screen.getByText('Choose your Learning Mode')).toBeTruthy();
    expect(screen.queryByText('Practice for your U.S. citizenship interview with an AI coach.')).toBeNull();

    fireEvent.click(screen.getByRole('radio', { name: /practice mode/i }));
    expect(props.onSelectMode).toHaveBeenCalledWith('practice');
  });

  it('Back returns to the Welcome step', () => {
    const props = makeProps();
    render(<Harness {...props} />);

    fireEvent.click(screen.getByRole('button', { name: /let's get started/i }));
    fireEvent.click(screen.getByRole('button', { name: /back/i }));

    expect(props.onBack).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Practice for your U.S. citizenship interview with an AI coach.')).toBeTruthy();
    expect(screen.queryByText('Choose your Learning Mode')).toBeNull();
  });

  it('X and Escape each call onClose exactly once', () => {
    const props = makeProps();
    render(<Harness {...props} />);

    fireEvent.click(screen.getByRole('button', { name: /close/i }));
    expect(props.onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(document.documentElement, { key: 'Escape' });
    expect(props.onClose).toHaveBeenCalledTimes(2);
  });

  it('Skip calls onSkip exactly once and not onClose', () => {
    const props = makeProps();
    render(<Harness {...props} />);

    fireEvent.click(screen.getByRole('button', { name: /skip for now/i }));

    expect(props.onSkip).toHaveBeenCalledTimes(1);
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it('PLAN-REC-01 PR-02 L-19 pins Standard as the only Default-badged mode and skip as a non-selection', () => {
    const props = makeProps();
    const { unmount } = render(<Harness {...props} />);

    fireEvent.click(screen.getByRole('button', { name: /let's get started/i }));
    const standard = screen.getByRole('radio', { name: /standard interview/i });
    const practice = screen.getByRole('radio', { name: /practice mode/i });
    const study = screen.getByRole('radio', { name: /study mode/i });
    expect(standard.textContent).toContain('Default');
    expect(practice.textContent).not.toContain('Default');
    expect(study.textContent).not.toContain('Default');
    expect(props.onSelectMode).not.toHaveBeenCalled();

    unmount();
    render(<Harness {...props} />);
    fireEvent.click(screen.getByRole('button', { name: /skip for now/i }));
    expect(props.onSkip).toHaveBeenCalledTimes(1);
    expect(props.onSelectMode).not.toHaveBeenCalled();
  });

  it('Skip falls back to onClose when onSkip is not provided', () => {
    const props = makeProps();
    render(<Harness {...props} onSkip={undefined} />);

    fireEvent.click(screen.getByRole('button', { name: /skip for now/i }));

    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('exposes radiogroup semantics with three radio options', () => {
    render(<Harness {...makeProps()} />);

    fireEvent.click(screen.getByRole('button', { name: /let's get started/i }));

    const radiogroup = screen.getByRole('radiogroup', { name: /choose your learning mode/i });
    expect(radiogroup).toBeTruthy();
    expect(radiogroup.querySelectorAll('[role="radio"]')).toHaveLength(3);
  });

  it('marks the selected mode card with aria-checked=true', () => {
    render(<Harness {...makeProps()} />);

    fireEvent.click(screen.getByRole('button', { name: /let's get started/i }));
    const cards = screen.getAllByRole('radio');
    expect(cards[0].getAttribute('aria-checked')).toBe('false');

    fireEvent.click(cards[2]);
    expect(cards[2].getAttribute('aria-checked')).toBe('true');
  });

  it('links each mode card to its description for assistive technology', () => {
    render(<Harness {...makeProps()} />);

    fireEvent.click(screen.getByRole('button', { name: /let's get started/i }));
    for (const card of screen.getAllByRole('radio')) {
      const descriptionId = card.getAttribute('aria-describedby');
      expect(descriptionId).toBeTruthy();
      expect(document.getElementById(descriptionId!)?.textContent).toBeTruthy();
    }
  });

  it('supports arrow-key selection with a single tab stop in the radiogroup', () => {
    const props = makeProps();
    render(<Harness {...props} />);

    fireEvent.click(screen.getByRole('button', { name: /let's get started/i }));
    const group = screen.getByRole('radiogroup', { name: /choose your learning mode/i });
    let cards = screen.getAllByRole('radio');
    expect(cards.map((card) => card.getAttribute('tabindex'))).toEqual(['0', '-1', '-1']);

    fireEvent.keyDown(group, { key: 'ArrowDown' });
    expect(props.onSelectMode).toHaveBeenLastCalledWith('standard');
    cards = screen.getAllByRole('radio');
    expect(cards.map((card) => card.getAttribute('tabindex'))).toEqual(['0', '-1', '-1']);

    fireEvent.keyDown(group, { key: 'ArrowDown' });
    expect(props.onSelectMode).toHaveBeenLastCalledWith('practice');
    cards = screen.getAllByRole('radio');
    expect(cards.map((card) => card.getAttribute('tabindex'))).toEqual(['-1', '0', '-1']);

    fireEvent.keyDown(group, { key: 'End' });
    expect(props.onSelectMode).toHaveBeenLastCalledWith('study');
    fireEvent.keyDown(group, { key: 'Home' });
    expect(props.onSelectMode).toHaveBeenLastCalledWith('standard');
  });

  it('does not select or close via keyboard while saving', () => {
    const props = makeProps();
    render(<Harness {...props} startStep="mode" saving />);

    fireEvent.keyDown(screen.getByRole('radiogroup', { name: /choose your learning mode/i }), { key: 'ArrowDown' });
    fireEvent.keyDown(document.documentElement, { key: 'Escape' });

    expect(props.onSelectMode).not.toHaveBeenCalled();
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it('disables all actions, guards Escape, and announces the saving status', () => {
    const props = makeProps();
    render(<Harness {...props} saving />);

    expect(screen.getByRole('button', { name: /let's get started/i }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: /close/i }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('status').textContent).toContain('Saving your choice');
    fireEvent.keyDown(document.documentElement, { key: 'Escape' });
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it('constrains the dialog height and keeps the scrollable content area', () => {
    render(<Harness {...makeProps()} />);

    expect(screen.getByRole('dialog').className).toContain('max-h-[calc(100dvh-2rem)]');
    expect(screen.getByRole('dialog').querySelector('main')?.className).toContain('min-h-0');
  });

  it('shows the error panel with Retry and Continue anyway on save failure', () => {
    const props = makeProps();
    render(<Harness {...props} saveError="Database unavailable" />);

    expect(screen.getByText("We couldn't save your choice right now.")).toBeTruthy();
    expect(screen.getByRole('button', { name: /retry/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /continue anyway/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(props.onRetry).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /continue anyway/i }));
    expect(props.onContinueAnyway).toHaveBeenCalledTimes(1);
  });

  it('continues anyway without retrying when Continue anyway is clicked', () => {
    const props = makeProps();
    render(<Harness {...props} saveError="Database unavailable" />);

    fireEvent.click(screen.getByRole('button', { name: /continue anyway/i }));

    expect(props.onContinueAnyway).toHaveBeenCalledTimes(1);
    expect(props.onRetry).not.toHaveBeenCalled();
  });

  it('sets RTL direction for Arabic locale', async () => {
    const { default: i18n } = await import('i18next');
    await i18n.changeLanguage('ar-SA');
    try {
      render(<Harness {...makeProps()} />);

      const dialog = screen.getByRole('dialog');
      expect(dialog.getAttribute('dir')).toBe('rtl');

      fireEvent.click(screen.getByRole('button', { name: /لنبدأ/i }));
      const back = screen.getByRole('button', { name: /رجوع/i });
      expect(back.className).not.toContain('rtl:rotate-180');
      expect(back.querySelector('svg')?.getAttribute('class')).toContain('rtl:rotate-180');
    } finally {
      await i18n.changeLanguage('en-US');
    }
  });
});

/** F-17 PR-G2: the engine-owned three-step onboarding flow. */
describe('WelcomeModal engine-owned onboarding (PR-G2)', () => {
  function makePlan(mode: 'standard' | 'practice' | 'study' = 'practice'): RecommendationPlanResponse {
    return {
      engineMode: 'on',
      snapshotId: 'snapshot-1',
      plan: {
        engineVersion: '1.1.0',
        generatedAt: '2026-11-30T00:00:00.000Z',
        degraded: false,
        degradedReasons: [],
        primary: {
          id: `start_mode:${mode}`,
          type: 'start_mode',
          params: { mode, focusCategoryIds: ['symbols'], allFocusAreas: false },
          titleKey: `recommendation.action.start_mode.${mode}.title`,
          reasons: [{ code: 'PROFILE_KNOWS_SOME', params: {} }],
        },
        secondary: [],
      },
    };
  }

  function answerRequiredQuestions(): void {
    fireEvent.click(screen.getByRole('radio', { name: 'Pass my upcoming interview' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Within a month' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Almost none yet' }));
    fireEvent.click(screen.getByRole('radio', { name: "I'm just starting" }));
  }

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders Welcome, Learning Goal and Learning Mode as three steps', () => {
    render(<Harness {...makeProps()} engineMode="on" plan={makePlan()} />);

    expect(screen.getByText('Step 1 of 3')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /let's get started/i }));

    expect(screen.getByRole('heading', { name: 'Learning Goal' })).toBeTruthy();
    expect(screen.getByText('Step 2 of 3')).toBeTruthy();
    expect(screen.getByText('Answer four quick questions so your plan starts in the right place.')).toBeTruthy();

    answerRequiredQuestions();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(screen.getByRole('heading', { name: 'Choose Your Learning Mode' })).toBeTruthy();
    expect(screen.getByText('Step 3 of 3')).toBeTruthy();
  });

  it('debounces profile persistence by 400 ms and shows the inline save failure', async () => {
    vi.useFakeTimers();
    const props = {
      ...makeProps(),
      engineMode: 'on' as const,
      plan: makePlan(),
      onProfileAnswersChange: vi.fn().mockResolvedValue(undefined),
    };
    const { rerender } = render(<Harness {...props} />);

    fireEvent.click(screen.getByRole('button', { name: /let's get started/i }));
    fireEvent.click(screen.getByRole('radio', { name: 'Pass my upcoming interview' }));

    expect(props.onProfileAnswersChange).not.toHaveBeenCalled();
    await act(async () => { vi.advanceTimersByTime(399); });
    expect(props.onProfileAnswersChange).not.toHaveBeenCalled();
    await act(async () => { vi.advanceTimersByTime(1); });
    expect(props.onProfileAnswersChange).toHaveBeenCalledWith({ goal: 'pass_interview' });

    rerender(<Harness {...props} profileSaveError="Database unavailable" />);
    expect(screen.getByText(/couldn't save your answers/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /retry/i })).toBeTruthy();
  });

  it('preselects the recommended mode, renders only server reasons and answer chips', () => {
    render(
      <Harness
        {...makeProps()}
        engineMode="on"
        initialStep="mode"
        plan={makePlan('practice')}
        answers={{
          goal: 'pass_interview',
          timing: 'within_1_month',
          civics: 'some',
          english: 'just_starting',
        }}
      />,
    );

    expect(screen.getByRole('radio', { name: /practice/i }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText('Recommended for you')).toBeTruthy();
    expect(screen.getByText('You already know some civics answers.')).toBeTruthy();
    expect(screen.getByText('Based on your answers')).toBeTruthy();
    expect(screen.getByText('Pass my upcoming interview')).toBeTruthy();
  });

  it('uses the error fallback with no preselection and an enabled Continue', () => {
    render(
      <Harness
        {...makeProps()}
        engineMode="on"
        initialStep="mode"
        plan={null}
        planError="Plan unavailable"
      />,
    );

    expect(screen.getByText("We couldn't load your plan. You can still choose a mode.")).toBeTruthy();
    expect(
      screen.getAllByRole('radio').every((radio) => radio.getAttribute('aria-checked') === 'false'),
    ).toBe(true);
    expect((screen.getByRole('button', { name: 'Continue' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('disables Continue only while the plan is loading for up to 1.5 seconds', async () => {
    vi.useFakeTimers();
    render(
      <Harness
        {...makeProps()}
        engineMode="on"
        initialStep="mode"
        plan={makePlan()}
        planLoading
      />,
    );

    const continueButton = screen.getByRole('button', { name: 'Continue' }) as HTMLButtonElement;
    expect(continueButton.disabled).toBe(true);
    await act(async () => { vi.advanceTimersByTime(1500); });
    expect(continueButton.disabled).toBe(false);
  });

  it('records accepted or overridden when the learner continues', () => {
    const acceptedProps = {
      ...makeProps(),
      engineMode: 'on' as const,
      initialStep: 'mode' as const,
      plan: makePlan('practice'),
      onRecommendationEvent: vi.fn(),
    };
    const { unmount } = render(<Harness {...acceptedProps} />);
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(acceptedProps.onRecommendationEvent).toHaveBeenCalledWith('accepted');

    unmount();
    const overriddenProps = { ...acceptedProps, onRecommendationEvent: vi.fn() };
    render(<Harness {...overriddenProps} />);
    fireEvent.click(screen.getByRole('radio', { name: /study/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(overriddenProps.onRecommendationEvent).toHaveBeenCalledWith('overridden');
  });

  it('skips Step 3 to the deterministic Standard handoff without selecting a mode', () => {
    const props = {
      ...makeProps(),
      engineMode: 'on' as const,
      initialStep: 'mode' as const,
      plan: makePlan('practice'),
    };
    render(<Harness {...props} />);

    fireEvent.click(screen.getByRole('button', { name: /skip for now/i }));

    expect(props.onSkip).toHaveBeenCalledWith('standard');
    expect(props.onSelectMode).not.toHaveBeenCalled();
  });

  it('shows the dismissible English-exemption note for an exempting answer', () => {
    render(
      <Harness
        {...makeProps()}
        engineMode="on"
        initialStep="mode"
        plan={makePlan()}
        answers={{ exception: 'exception_50_20' }}
      />,
    );

    expect(screen.getByText('Your answers may exempt you from the English test.')).toBeTruthy();
  });
});
