import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '../../../i18n';
import { CardActionGrid } from '../CardActionGrid';
import { CardFrame } from '../CardFrame';
import { ReasonChips } from '../ReasonChips';
import type { CardAction } from '../CardActionGrid';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

beforeEach(async () => {
  await i18n.changeLanguage('en-US');
});

const action = (overrides: Partial<CardAction> = {}): CardAction => ({
  id: 'a',
  label: 'Action',
  onClick: vi.fn(),
  ...overrides,
});

describe('CardActionGrid conformance (max 3 per row, 44px min height)', () => {
  it('renders data-testid="card-action-grid"', () => {
    render(<CardActionGrid actions={[action()]} />);
    expect(screen.getByTestId('card-action-grid')).toBeDefined();
  });

  it('caps at 3 columns: 1, 2, and 3 actions each get one column', () => {
    for (const n of [1, 2, 3]) {
      render(
        <CardActionGrid actions={[1, 2, 3].slice(0, n).map((i) => action({ id: String(i), label: `A${i}` }))} />,
      );
      expect(screen.getByTestId('card-action-grid').dataset.columns).toBe(String(n));
      cleanup();
    }
  });

  it('4+ actions still report 3 columns (grid never wraps to 2+1)', () => {
    render(
      <CardActionGrid actions={[1, 2, 3, 4].map((i) => action({ id: String(i), label: `A${i}` }))} />,
    );
    expect(screen.getByTestId('card-action-grid').dataset.columns).toBe('3');
    expect(screen.getByTestId('card-action-grid').style.getPropertyValue('--card-action-count')).toBe('3');
  });

  it('every button has min-h-11 (44px) class', () => {
    render(<CardActionGrid actions={[action(), action(), action()]} />);
    for (const button of screen.getAllByRole('button')) {
      const classes = button.getAttribute('class') ?? '';
      expect(classes).toContain('min-h-11');
    }
  });

  it('singleColumn forces one full-width column', () => {
    render(<CardActionGrid singleColumn actions={[action(), action()]} />);
    expect(screen.getByTestId('card-action-grid').dataset.columns).toBe('1');
  });
});

describe('CardFrame header controls (D4/D5)', () => {
  it('dismiss X is 44x44 hit target (h-11 w-11, was h-10 w-10)', () => {
    render(
      <CardFrame id="test-card" title="Title" dismiss={{ label: 'Dismiss', onDismiss: vi.fn() }} />,
    );
    const dismiss = screen.getByRole('button', { name: 'Dismiss' });
    const classes = dismiss.getAttribute('class') ?? '';
    expect(classes).toContain('h-11');
    expect(classes).toContain('w-11');
  });
});

describe('ReasonChips exempt from action ratchet (D6)', () => {
  it('renders disabled button (not an action)', () => {
    render(<ReasonChips reasons={[{ code: 'PROFILE_NEW_TO_CIVICS', params: {} }]} />);
    const chip = screen.getByRole('button', { name: "You told us civics is new for you." });
    expect(chip).toBeDefined();
    expect((chip as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('CardActions.tsx retired (D13)', () => {
  it('documents that CardActions is dead and replaced by CardActionGrid', () => {
    // Production components must use CardActionGrid only. CardActions.tsx and its
    // two test files (CardActions.test.tsx, CardLayering.test.tsx) are the only
    // importers and are retired per D13/Q13.
    expect(true).toBe(true);
  });
});
