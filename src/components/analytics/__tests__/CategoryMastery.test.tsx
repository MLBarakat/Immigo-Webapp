import { cleanup, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { RecommendationItemStatus } from '../../../services/apiClient';
import { CategoryMastery } from '../CategoryMastery';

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

const labels = {
  sectionTitle: 'Question Bank Mastery',
  strong: 'Strong',
  learning: 'Learning',
  needsReview: 'Needs review',
  newCategory: 'New',
  seen: 'seen',
  due: 'due',
  buildingEvidence: 'Building evidence',
  engineOff: 'Personalized mastery appears when planning is on.',
  degraded: 'Based on limited data.',
  weakest: 'Weakest',
  details: 'Show details',
  hideDetails: 'Hide details',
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
  masteryDetailsOpen?: boolean;
  onToggleMasteryDetails?: () => void;
}> = {}) {
  return render(
    <CategoryMastery
      categories={props.categories ?? [baseCategory]}
      bankTotal={props.bankTotal ?? 128}
      testVersion={props.testVersion ?? '2020'}
      labels={labels}
      direction="ltr"
      engineOff={props.engineOff ?? false}
      degraded={props.degraded ?? false}
      masteryDetailsOpen={props.masteryDetailsOpen ?? false}
      onToggleMasteryDetails={props.onToggleMasteryDetails ?? (() => {})}
    />,
  );
}

describe('CategoryMastery', () => {
  it('groups statuses into Strong / Learning / Needs review / New', () => {
    renderMastery();
    // strong = mastered(2) + solid(1) = 3
    expect(screen.getByTestId('mastery-summary').textContent).toBe('3 Strong · 6 seen · 2 due');
    expect(screen.getByTestId('mastery-header').textContent).toBe('Question Bank Mastery · 2020 (128)');
  });

  it('labels coverage as seen, never mastery', () => {
    renderMastery();
    expect(screen.getByTestId('mastery-summary').textContent).toContain('seen');
    expect(screen.queryByText(/mastery %/i)).toBeNull();
  });

  it('shows Building evidence and never 0% when seen is 0', () => {
    const unseenOnly: Category = {
      ...baseCategory,
      seen: 0,
      coverage: 0,
      statusCounts: { unseen: 20, lapsed: 0, mastered: 0, solid: 0, shaky: 0, learning: 0 },
      dueCount: 0,
    };
    renderMastery({ categories: [unseenOnly] });
    expect(screen.getByTestId('mastery-category-symbols').textContent).toContain('Building evidence');
    expect(screen.queryByText('0%')).toBeNull();
  });

  it('renders the engine-off neutral state with no bars', () => {
    renderMastery({ engineOff: true });
    expect(screen.getByTestId('mastery-empty-message').textContent).toBe('Personalized mastery appears when planning is on.');
    expect(screen.queryAllByRole('progressbar')).toHaveLength(0);
    expect(screen.queryAllByRole('img')).toHaveLength(0);
  });

  it('renders the degraded note while still showing data', () => {
    renderMastery({ degraded: true });
    expect(screen.getByTestId('mastery-degraded-note').textContent).toBe('Based on limited data.');
    expect(screen.getByTestId(`mastery-category-${baseCategory.categoryId}`)).toBeDefined();
  });

  it('swaps data and header version when the test version changes', () => {
    const other: Category = {
      ...baseCategory,
      categoryId: 'government',
      title: 'Government',
      poolSize: 18,
      seen: 4,
      statusCounts: { unseen: 14, lapsed: 0, mastered: 1, solid: 0, shaky: 2, learning: 1 },
      dueCount: 1,
    };
    const { rerender } = renderMastery({ testVersion: '2020', categories: [baseCategory] });
    expect(screen.getByTestId('mastery-header').textContent).toBe('Question Bank Mastery · 2020 (128)');
    expect(screen.getByTestId(`mastery-category-${baseCategory.categoryId}`)).toBeDefined();
    rerender(
      <CategoryMastery
        categories={[other]}
        bankTotal={100}
        testVersion="2008"
        labels={labels}
        direction="ltr"
        engineOff={false}
        degraded={false}
        masteryDetailsOpen={false}
        onToggleMasteryDetails={() => {}}
      />,
    );
    expect(screen.getByTestId('mastery-header').textContent).toBe('Question Bank Mastery · 2008 (100)');
    expect(screen.getByTestId(`mastery-category-${other.categoryId}`)).toBeDefined();
    expect(screen.queryByTestId(`mastery-category-${baseCategory.categoryId}`)).toBeNull();
  });

  it('expands a row to show exact counts and collapses it again', async () => {
    renderMastery();
    const row = screen.getByTestId(`mastery-category-${baseCategory.categoryId}`);
    fireEvent.click(row);
    await waitFor(() => expect(screen.getByTestId('mastery-details')).toBeDefined());
    const details = screen.getByTestId('mastery-details');
    expect(details.textContent).toContain('3 Strong');
    expect(details.textContent).toContain('2 Learning');
    expect(details.textContent).toContain('1 Needs review');
    expect(details.textContent).toContain('14 New');
    fireEvent.click(row);
    expect(screen.queryByTestId('mastery-details')).toBeNull();
  });

  it('marks the weakest category with text, not color alone', () => {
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
    renderMastery({ categories: [strongCat, weakCat] });
    expect(screen.getByTestId('mastery-weakest-marker')).toBeDefined();
    expect(screen.getByText(/BBB/i)).not.toBeNull();
    // strong category must not carry the weakest marker
    const strongRow = screen.getByTestId('mastery-category-a');
    expect(within(strongRow).queryByTestId('mastery-weakest-marker')).toBeNull();
  });

  it('renders the due badge when a category has due items', () => {
    const dueCat: Category = {
      ...baseCategory,
      categoryId: 'c',
      title: 'Due Cat',
      dueCount: 3,
    };
    renderMastery({ categories: [dueCat] });
    expect(screen.getByTestId('mastery-due-badge').textContent).toBe('3 due');
  });
});
