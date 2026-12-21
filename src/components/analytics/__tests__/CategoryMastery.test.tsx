import { cleanup, render, screen, fireEvent, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RecommendationItemStatus } from '../../../services/apiClient';
import { CategoryMastery, type CategoryMasteryLabels } from '../CategoryMastery';

afterEach(() => cleanup());

type Category = {
  categoryId: string;
  title: string;
  poolSize: number;
  seen: number;
  coverage: number;
  statusCounts: Record<RecommendationItemStatus, number>;
  dueCount: number;
};

const labels: CategoryMasteryLabels = {
  sectionTitle: 'Question Bank Coverage',
  strong: 'Strong',
  learning: 'Learning',
  needsReview: 'Review again',
  newCategory: 'Not started',
  seen: 'seen',
  due: 'due',
  dueToday: 'due today',
  buildingEvidence: 'Answer a few questions to see your coverage',
  engineOff: 'Personalized coverage appears when planning is on.',
  degraded: 'Based on limited data.',
  weakest: 'Needs the most work',
  showDetails: 'View focus area details',
  hideDetails: 'Hide focus area details',
};

const baseCategory: Category = {
  categoryId: 'symbols',
  title: 'Symbols',
  poolSize: 20,
  seen: 6,
  coverage: 0.3,
  statusCounts: { unseen: 14, lapsed: 1, mastered: 2, solid: 1, shaky: 1, learning: 1 },
  dueCount: 2,
};

function renderMastery(props: Partial<{
  categories: Category[];
  bankTotal: number;
  testVersion: '2008' | '2020';
  engineOff: boolean;
  degraded: boolean;
  detailsOpen: boolean;
  onToggleDetails: () => void;
}> = {}) {
  return render(
    <CategoryMastery
      categories={props.categories ?? [baseCategory]}
      bankTotal={props.bankTotal ?? 128}
      testVersion={props.testVersion ?? '2020'}
      labels={labels}
      engineOff={props.engineOff ?? false}
      degraded={props.degraded ?? false}
      detailsOpen={props.detailsOpen ?? false}
      onToggleDetails={props.onToggleDetails ?? vi.fn()}
    />,
  );
}

describe('CategoryMastery (T1.10-T1.13, PR-D L-2)', () => {
  it('colour-codes every bar segment (SegmentBar paints with currentColor, so text-* classes)', () => {
    const { container } = renderMastery();

    const rects = Array.from(container.querySelectorAll('svg rect'))
      .filter(rect => (rect.getAttribute('class') ?? '').includes('status'));
    expect(rects.length).toBeGreaterThan(0);
    for (const rect of rects) {
      const className = rect.getAttribute('class') ?? '';
      // bg-* does not colour an SVG rect: the bar would render black.
      expect(className).toMatch(/\btext-status-(strong|learning|review|not-started)\b/);
      expect(className).not.toMatch(/\bbg-/);
    }
  });

  it('hides the focus-area rows and shows the totals when details are closed', () => {
    const onToggleDetails = vi.fn();
    renderMastery({ onToggleDetails });

    const section = screen.getByTestId('mastery-section');
    // strong = mastered(2) + solid(1) = 3; learning = shaky(1)+learning(1) = 2;
    // reviewAgain = lapsed(1); notStarted = unseen(14)
    expect(section.textContent).toContain('3 Strong');
    expect(section.textContent).toContain('2 Learning');
    expect(section.textContent).toContain('1 Review again');
    expect(section.textContent).toContain('14 Not started');
    expect(section.textContent).toContain('6 / 20 seen');
    expect(section.textContent).toContain('2 due today');
    expect(screen.getByTestId('coverage-bar')).toBeTruthy();
    expect(screen.queryByTestId('mastery-category-symbols')).toBeNull();

    const toggle = screen.getByTestId('coverage-details-toggle');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.textContent).toBe('View focus area details');
    fireEvent.click(toggle);
    expect(onToggleDetails).toHaveBeenCalledOnce();
  });

  it('shows every focus area and the hide label when details are open', () => {
    const onToggleDetails = vi.fn();
    const second: Category = {
      ...baseCategory,
      categoryId: 'government',
      title: 'Principles of American Democracy',
      poolSize: 18,
      seen: 2,
      statusCounts: { unseen: 16, lapsed: 0, mastered: 1, solid: 0, shaky: 1, learning: 0 },
      dueCount: 0,
    };
    renderMastery({ categories: [baseCategory, second], detailsOpen: true, onToggleDetails });

    expect(screen.getByTestId('mastery-category-symbols')).toBeTruthy();
    expect(screen.getByTestId('mastery-category-government')).toBeTruthy();
    // Titles wrap; the row never truncates.
    expect(document.body.innerHTML).not.toContain('truncate');
    // The bar is its own block, not inside the text line.
    const row = screen.getByTestId('mastery-category-symbols');
    const bar = within(row).getByTestId('coverage-bar-symbols');
    expect(bar.closest('p')).toBeNull();

    const toggle = screen.getByTestId('coverage-details-toggle');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.textContent).toBe('Hide focus area details');
    fireEvent.click(toggle);
    expect(onToggleDetails).toHaveBeenCalledOnce();
  });

  it('shows the due badge only when a focus area has due items', () => {
    renderMastery({ categories: [baseCategory], detailsOpen: true });
    expect(screen.getByTestId('mastery-due-badge').textContent).toBe('2 due today');

    cleanup();
    renderMastery({
      categories: [{ ...baseCategory, dueCount: 0 }],
      detailsOpen: true,
    });
    expect(screen.queryByTestId('mastery-due-badge')).toBeNull();
  });

  it('marks the weakest focus area with an icon and text, never colour alone', () => {
    const strongCat: Category = {
      ...baseCategory,
      categoryId: 'a',
      title: 'AAA',
      statusCounts: { unseen: 5, lapsed: 0, mastered: 10, solid: 5, shaky: 0, learning: 0 },
      dueCount: 0,
    };
    const weakCat: Category = {
      ...baseCategory,
      categoryId: 'b',
      title: 'BBB',
      statusCounts: { unseen: 19, lapsed: 0, mastered: 0, solid: 0, shaky: 1, learning: 0 },
      dueCount: 0,
    };
    renderMastery({ categories: [strongCat, weakCat], detailsOpen: true });

    const weakRow = screen.getByTestId('mastery-category-b');
    expect(within(weakRow).getByTestId('mastery-weakest-marker').textContent).toContain('Needs the most work');
    expect(within(weakRow).getByTestId('mastery-weakest-marker').querySelector('svg')).toBeTruthy();
    expect(within(screen.getByTestId('mastery-category-a')).queryByTestId('mastery-weakest-marker')).toBeNull();
  });

  it('bar segments are non-zero and proportional (regression for inline spans with no width)', () => {
    renderMastery();
    const bar = screen.getByTestId('coverage-bar');
    const rects = Array.from(bar.querySelectorAll('rect[data-testid^="segment-"]')) as SVGRectElement[];
    expect(rects).toHaveLength(4);
    const widths = rects.map((rect) => Number(rect.getAttribute('width')));
    expect(widths.every((width) => width > 0)).toBe(true);
    // 14 Not started out of 20 is the largest share.
    const notStarted = Number(screen.getByTestId('segment-notStarted').getAttribute('width'));
    expect(notStarted).toBeGreaterThan(Math.max(...widths.filter((width) => width !== notStarted)));
  });

  it('renders the neutral engine-off state without a details toggle', () => {
    renderMastery({ engineOff: true });
    expect(screen.getByTestId('mastery-empty-message').textContent).toBe(
      'Personalized coverage appears when planning is on.',
    );
    expect(screen.queryByTestId('coverage-bar')).toBeNull();
    expect(screen.queryByTestId('coverage-details-toggle')).toBeNull();
  });

  it('shows the degraded note while still showing data', () => {
    renderMastery({ degraded: true, detailsOpen: true });
    expect(screen.getByTestId('mastery-degraded-note').textContent).toBe('Based on limited data.');
    expect(screen.getByTestId('mastery-category-symbols')).toBeTruthy();
  });
});
