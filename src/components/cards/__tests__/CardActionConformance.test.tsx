import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '../../../i18n';
import { CardActionGrid } from '../CardActionGrid';
import { CardFrame } from '../CardFrame';
import { CardStageContext } from '../cardStageContext';
import { ReasonChips } from '../ReasonChips';
import { DailyBriefCard } from '../DailyBriefCard';
import { WelcomeBackCard } from '../WelcomeBackCard';
import { ResumeInterviewCard } from '../ResumeInterviewCard';
import { InterviewNotStartedCard } from '../InterviewNotStartedCard';
import { SessionSummaryCard } from '../SessionSummaryCard';
import { ReportDecision } from '../report/ReportDecision';
import type { CardAction } from '../CardActionGrid';
import type { DailyBriefPayload, InterviewNotStartedPayload, ResumeErrorPayload, ResumePayload, WelcomeBackPayload } from '../../../utils/cards/cardTypes';
import type { ActivitySummaryPayload } from '../../../utils/cards/cardTypes';
import type { RecommendationMessageAction } from '../../../context/conversationContextTypes';
import type { MockExamReview } from '../../../services/apiClient';

/**
 * Phase 0A card action conformance contract (plan §3A.2 step 3, audit D1–D13).
 *
 * Red before migration:
 * - a 4th action sits in the same grid (wraps 3+1);
 * - text-link action rows are 36 px and sit outside the grid;
 * - header X is 40 px and Details is 32 px;
 * - confirm/retry/Not-Started grids live in the clippable card body;
 * - report Save/Back/Use-this-focus are content-width, not in the grid;
 * - report outcome tiles have uneven heights.
 */

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

beforeEach(async () => {
  await i18n.changeLanguage('en-US');
});

const makeAction = (overrides: Partial<RecommendationMessageAction> = {}): RecommendationMessageAction => ({
  kind: 'recommendation',
  actionId: 'rec-1',
  actionType: 'start_mode',
  params: { mode: 'practice' },
  titleKey: 'workspace.cards.dailyTitle',
  snapshotId: null,
  label: 'Continue',
  variant: 'primary',
  ...overrides,
} as RecommendationMessageAction);

const gridAction = (overrides: Partial<CardAction> = {}): CardAction => ({
  id: 'a',
  label: 'Action',
  onClick: vi.fn(),
  ...overrides,
});

/** Every button that is an action (not header controls, not ReasonChips, not report option tiles). */
function actionButtons(card: HTMLElement): HTMLButtonElement[] {
  return Array.from(card.querySelectorAll('button')).filter((button) => {
    if (button.closest('header')) return false;
    // ReasonChips render a disabled <button role="button">, not an action (D6).
    if (button.getAttribute('role') === 'button') return false;
    return true;
  });
}

function expectActionContract(card: HTMLElement): void {
  for (const grid of Array.from(card.querySelectorAll('[data-testid="card-action-grid"]'))) {
    expect(
      grid.querySelectorAll('button').length,
      `grid must hold at most 3 actions (one row, no 3+1 wrap): ${grid.textContent ?? ''}`,
    ).toBeLessThanOrEqual(3);
  }
  for (const button of actionButtons(card)) {
    expect(
      button.closest('[data-testid="card-action-grid"]'),
      `action "${button.textContent ?? ''}" must live in CardActionGrid, not a text-link row`,
    ).not.toBeNull();
    expect(
      button.getAttribute('class') ?? '',
      `action "${button.textContent ?? ''}" must keep the 44 px minimum height`,
    ).toContain('min-h-11');
  }
}

function bodyOf(cardId: string): HTMLElement {
  return screen.getByTestId(`${cardId}-body`);
}

describe('CardActionGrid base contract', () => {
  it('renders data-testid="card-action-grid" and caps columns at 3 for 1, 2 and 3 actions', () => {
    for (const n of [1, 2, 3]) {
      render(
        <CardActionGrid actions={[1, 2, 3].slice(0, n).map((i) => gridAction({ id: String(i), label: `A${i}` }))} />,
      );
      expect(screen.getByTestId('card-action-grid').dataset.columns).toBe(String(n));
      cleanup();
    }
  });

  it('every grid button has the 44 px minimum height', () => {
    render(<CardActionGrid actions={[gridAction(), gridAction(), gridAction()]} />);
    for (const button of screen.getAllByRole('button')) {
      expect(button.getAttribute('class') ?? '').toContain('min-h-11');
    }
  });

  it('singleColumn forces one full-width column', () => {
    render(<CardActionGrid singleColumn actions={[gridAction(), gridAction()]} />);
    expect(screen.getByTestId('card-action-grid').dataset.columns).toBe('1');
  });
});

describe('CardFrame header controls (D4/D5)', () => {
  it('dismiss X is a 44x44 target (D4)', () => {
    render(<CardFrame id="test-card" title="Title" dismiss={{ label: 'Dismiss', onDismiss: vi.fn() }}>Body</CardFrame>);
    const classes = screen.getByRole('button', { name: 'Dismiss' }).getAttribute('class') ?? '';
    expect(classes).toContain('h-11');
    expect(classes).toContain('w-11');
  });

  it('Details toggle keeps a 44 px hit area (D5)', () => {
    render(
      <CardStageContext.Provider value={{ tier: 1, mode: 'center', scrollAllowed: false }}>
        <CardFrame id="test-card" title="Title" details={<p>Details</p>}>Body</CardFrame>
      </CardStageContext.Provider>,
    );
    const toggle = screen.getByRole('button', { name: /details/i });
    expect(toggle.getAttribute('class') ?? '').toContain('min-h-11');
  });
});

describe('ReasonChips stay exempt (D6)', () => {
  it('renders a disabled button that is not an action', () => {
    render(<ReasonChips reasons={[{ code: 'PROFILE_NEW_TO_CIVICS', params: {} }]} />);
    const chip = screen.getByRole('button', { name: 'You told us civics is new for you.' });
    expect((chip as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('Daily Brief actions (D2)', () => {
  const basePayload: DailyBriefPayload = {
    snapshotId: 'snap-1',
    engineMode: 'on',
    actions: [makeAction(), makeAction({ actionId: 'rec-2', actionType: 'start_mode', params: { mode: 'study' }, label: 'Study' })],
    degraded: false,
    yesterdayReport: { id: 'report-1', date: '2026-12-24' },
  };

  it('keeps Yesterday\'s report in the action grid at 44 px, not a 36 px text link', () => {
    render(
      <DailyBriefCard
        payload={basePayload}
        accountDate="2026-12-25"
        onApply={vi.fn(async () => true)}
        onStartStandard={vi.fn(async () => true)}
        onDismiss={vi.fn()}
        onOpenReport={vi.fn()}
      />,
    );
    const card = screen.getByTestId('daily-brief-card');
    expectActionContract(card);
    const report = within(card).getByRole('button', { name: "Yesterday's report" });
    expect(report.closest('[data-testid="card-action-grid"]')).not.toBeNull();
    expect(report.getAttribute('class') ?? '').toContain('min-h-11');
  });

  it('keeps at most 3 grid actions even with primary, secondary, report and Not now', () => {
    render(
      <DailyBriefCard
        payload={basePayload}
        accountDate="2026-12-25"
        onApply={vi.fn(async () => true)}
        onStartStandard={vi.fn(async () => true)}
        onDismiss={vi.fn()}
        onOpenReport={vi.fn()}
      />,
    );
    const card = screen.getByTestId('daily-brief-card');
    expectActionContract(card);
    expect(within(card).getAllByRole('button', { name: /not now/i }).length).toBeGreaterThan(0);
    expect(within(card).getByRole('button', { name: "Yesterday's report" })).toBeDefined();
  });
});

describe('Welcome Back actions (D1)', () => {
  const base: WelcomeBackPayload = {
    weeklyAnswered: 8,
    weeklyTarget: 10,
    today: { kind: 'interview', passed: true, correct: 6, asked: 8 },
    savedNextStep: null,
    recommendation: makeAction(),
    dueCount: 3,
    strongDelta: 2,
    gapDays: null,
  };

  const renderCard = (payload: WelcomeBackPayload) => {
    render(
      <WelcomeBackCard
        payload={payload}
        accountDate="2026-12-25"
        onApply={vi.fn(async () => true)}
        onChooseMode={vi.fn()}
        onOpenTodayReport={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );
    return screen.getByTestId('welcome-back-card');
  };

  it('same-day, no saved step: 4 actions today must not share one grid row', () => {
    const card = renderCard(base);
    expectActionContract(card);
    for (const name of [/continue/i, /choose another/i, /open today's report/i, /not now/i]) {
      expect(within(card).getAllByRole('button', { name }).length).toBeGreaterThan(0);
    }
  });

  it('same-day, saved next step: 4 actions today must not share one grid row', () => {
    const saved = makeAction({ actionId: 'saved', ctaKey: 'workspace.cards.welcomeContinueWith' });
    const card = renderCard({
      ...base,
      savedNextStep: { action: saved, decidedAt: '2026-12-25T09:00:00Z', missed: [] },
    });
    expectActionContract(card);
    for (const name of [/choose another/i, /open today's report/i]) {
      expect(within(card).getByRole('button', { name })).toBeDefined();
    }
  });

  it('gap variant keeps 3 equal grid actions', () => {
    const card = renderCard({ ...base, gapDays: 4, today: null });
    expectActionContract(card);
  });
});

describe('Resume Interview actions (D1/D11)', () => {
  const resume = (overrides: Partial<ResumePayload> = {}): ResumePayload => ({
    exam: {
      id: 'exam-1',
      test_version: '2020',
      current_index: 3,
      question_ids: ['a', 'b', 'c', 'd'],
      correct_count: 2,
      incorrect_count: 1,
      include_english_simulation: false,
      english_stage: 'none',
      updated_at: '2026-12-25T09:00:00.000Z',
    },
    answered: 3,
    remaining: 7,
    testVersion: '2020',
    correct: 2,
    neededToPass: 4,
    remainingMax: 7,
    failRemaining: 3,
    maxQuestions: 10,
    verdictSequence: ['correct', 'incorrect', 'correct'],
    pausedAt: '2026-12-25T09:00:00.000Z',
    ...overrides,
  });

  const renderCard = (payload: ResumePayload | ResumeErrorPayload, warmUp = false) => {
    render(
      <ResumeInterviewCard
        payload={payload}
        onResume={vi.fn(async () => true)}
        onStartNew={vi.fn(async () => true)}
        onRetry={vi.fn()}
        onDismiss={vi.fn()}
        {...(warmUp ? { onWarmUp: vi.fn(async () => true) } : {})}
      />,
    );
    return screen.getByTestId('resume-interview-card');
  };

  it('default keeps 3 equal grid actions in the footer', () => {
    const card = renderCard(resume());
    expectActionContract(card);
    expect(bodyOf('resume-interview-card').querySelector('[data-testid="card-action-grid"]')).toBeNull();
  });

  it('with a due warm-up: 4 actions today must not share one grid row', () => {
    const card = renderCard(
      resume({ warmUp: { action: makeAction({ actionType: 'review_due' }), dueCount: 6 } }),
      true,
    );
    expectActionContract(card);
    expect(within(card).getByRole('button', { name: /warm up first/i })).toBeDefined();
    expect(bodyOf('resume-interview-card').querySelector('[data-testid="card-action-grid"]')).toBeNull();
  });

  it('confirming "Start new" row lives in the footer, not the body (D11)', () => {
    const card = renderCard(resume());
    fireEvent.click(within(card).getByRole('button', { name: /start new/i }));
    expectActionContract(card);
    expect(bodyOf('resume-interview-card').querySelector('[data-testid="card-action-grid"]')).toBeNull();
    const footerGrid = card.querySelector('[data-testid="card-action-grid"]');
    expect(footerGrid?.querySelectorAll('button').length).toBe(2);
  });

  it('lookup error retry row lives in the footer, not the body (D11)', () => {
    const card = renderCard({ kind: 'error' });
    expectActionContract(card);
    expect(bodyOf('resume-interview-card').querySelector('[data-testid="card-action-grid"]')).toBeNull();
  });
});

describe('Interview Not Started actions (D1/D11)', () => {
  const payload = (primary: InterviewNotStartedPayload['primary']): InterviewNotStartedPayload => ({
    simulationsThisWeek: 2,
    passedThisWeek: 1,
    weeklyAnswered: 12,
    weeklyTarget: 30,
    primary,
  });

  it('with a recommendation: 4 actions today must not share one row, and the row is in the footer', () => {
    render(
      <InterviewNotStartedCard
        payload={payload(makeAction())}
        onApply={vi.fn(async () => true)}
        onStartInterview={vi.fn()}
        onChooseMode={vi.fn()}
        onFinishForNow={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );
    const card = screen.getByTestId('interview-not-started-card');
    expectActionContract(card);
    expect(bodyOf('interview-not-started-card').querySelector('[data-testid="card-action-grid"]')).toBeNull();
    for (const name of [/continue/i, /start interview/i, /choose another/i, /finish for now/i]) {
      expect(within(card).getByRole('button', { name })).toBeDefined();
    }
  });

  it('without a recommendation: 3 actions in the footer', () => {
    render(
      <InterviewNotStartedCard
        payload={payload(null)}
        onApply={vi.fn(async () => true)}
        onStartInterview={vi.fn()}
        onChooseMode={vi.fn()}
        onFinishForNow={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );
    const card = screen.getByTestId('interview-not-started-card');
    expectActionContract(card);
    expect(bodyOf('interview-not-started-card').querySelector('[data-testid="card-action-grid"]')).toBeNull();
  });
});

describe('Session Summary actions (D3)', () => {
  const base: ActivitySummaryPayload = {
    activityId: 'act-1',
    mode: 'practice',
    outcome: 'completed',
    answered: 5,
    correct: 3,
    partial: 1,
    incorrect: 1,
    firstTry: null,
    focusAreas: [],
    dueCount: null,
    questionsStudied: null,
    position: null,
    durationMinutes: null,
    interrupted: false,
    completed: true,
  };

  const renderCard = (overrides: Partial<ActivitySummaryPayload>) => {
    render(
      <SessionSummaryCard
        payload={{ ...base, ...overrides } as ActivitySummaryPayload}
        onApply={vi.fn(async () => true)}
        onKeep={vi.fn()}
        onFinish={vi.fn()}
        onDismiss={vi.fn()}
        onChooseMode={vi.fn()}
      />,
    );
    return screen.getByTestId('session-summary-card');
  };

  it('server options: Choose another and Finish are grid actions at 44 px, not 36 px text links', () => {
    const card = renderCard({
      options: [
        { id: 'next-set', kind: 'next_set', size: 5, estMinutes: 5, recommended: true },
        { id: 'quick', kind: 'quick_quiz', size: 5, estMinutes: 3, recommended: false },
        { id: 'bonus', kind: 'bonus', size: 3, estMinutes: 3, recommended: false },
        { id: 'finish', kind: 'finish', recommended: false },
      ],
    });
    expectActionContract(card);
    expect(within(card).getByRole('button', { name: /choose another/i })).toBeDefined();
    expect(within(card).getByRole('button', { name: /finish for today/i })).toBeDefined();
  });

  it('legacy summary: Finish for now is a grid action at 44 px', () => {
    const card = renderCard({ answered: 0, correct: 0, partial: 0, incorrect: 0 });
    expectActionContract(card);
    expect(within(card).getByRole('button', { name: /finish for now/i })).toBeDefined();
  });
});

describe('Interview Report decision actions (D8/D9/D10)', () => {
  const review: MockExamReview = {
    report: '',
    feedback: {
      summary: 'Summary.',
      strengths: [],
      suggestions: [],
      recommendedMode: 'practice',
      recommendationReason: '',
      recommendedChoice: 'practice',
    },
    scorecard: {
      testVersion: '2020',
      civics: {
        correct: 10,
        incorrect: 2,
        total: 12,
        accuracyPercent: 83,
        passAt: 12,
        thresholdReached: false,
      },
      english: { included: false },
    },
    questionOutcomes: [],
    suggestedFocus: [{ id: 'principles-of-american-government', label: 'Principles of American Government' }],
    missedFocusAreas: [],
  };

  const renderDecision = (pendingChoice: 'new_interview' | 'practice') => {
    render(
      <ReportDecision
        examId="exam-1"
        review={review}
        showNextStep
        currentDecision={null}
        pendingChoice={pendingChoice}
        selectedFocusIds={[]}
        allFocusAreas
        decisionSaving={false}
        decisionError={null}
        localError={null}
        continuing={false}
        continueError={null}
        saving={false}
        onChoose={vi.fn()}
        onApplySuggestedFocus={vi.fn()}
        onFocusSelection={vi.fn()}
        onConfirmChoiceFor={() => 'confirmChoice'}
        onSaveChoice={vi.fn()}
        onContinueWithSavedDecision={vi.fn()}
        onBack={vi.fn()}
      />,
    );
  };

  it('pending choice renders Save and Back as equal grid actions (D9)', () => {
    renderDecision('new_interview');
    const grid = screen.getByTestId('card-action-grid');
    const buttons = within(grid).getAllByRole('button');
    expect(buttons.length).toBe(2);
    expect(buttons.map((button) => button.textContent?.trim())).toEqual(['Save', 'Back']);
    for (const button of buttons) {
      expect(button.getAttribute('class') ?? '').toContain('min-h-11');
    }
  });

  it('"Use this focus" is a grid action at 44 px (D9)', () => {
    renderDecision('practice');
    const useFocus = screen.getByRole('button', { name: /use this focus/i });
    expect(useFocus.closest('[data-testid="card-action-grid"]')).not.toBeNull();
    expect(useFocus.getAttribute('class') ?? '').toContain('min-h-11');
  });

  it('outcome tiles are in a grid with equal row heights (D8)', () => {
    render(
      <ReportDecision
        examId="exam-1"
        review={review}
        showNextStep
        currentDecision={null}
        pendingChoice={null}
        selectedFocusIds={[]}
        allFocusAreas
        decisionSaving={false}
        decisionError={null}
        localError={null}
        continuing={false}
        continueError={null}
        saving={false}
        onChoose={vi.fn()}
        onApplySuggestedFocus={vi.fn()}
        onFocusSelection={vi.fn()}
        onConfirmChoiceFor={() => 'confirmChoice'}
        onSaveChoice={vi.fn()}
        onContinueWithSavedDecision={vi.fn()}
        onBack={vi.fn()}
      />,
    );
    const tile = screen.getByRole('button', { name: /practice/i });
    const row = tile.parentElement;
    expect(row?.getAttribute('class') ?? '').toContain('auto-rows-fr');
  });
});
