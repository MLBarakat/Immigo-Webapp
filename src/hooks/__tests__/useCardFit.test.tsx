import { useRef } from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  cardAvailableHeight,
  cardFitMode,
  chooseCardTier,
  useCardFit,
} from '../useCardFit';

afterEach(cleanup);

const measure = (element: HTMLElement): number => Number(element.dataset.h ?? 0);

interface HarnessProps {
  stageHeight: number;
  cardHeight: number;
  cardKey: string;
  active?: boolean;
  scrollAllowed?: boolean;
}

function Harness({
  stageHeight,
  cardHeight,
  cardKey,
  active = true,
  scrollAllowed = false,
}: HarnessProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const fit = useCardFit({
    active,
    cardKey,
    stageRef,
    cardRef,
    scrollAllowed,
    measure,
  });

  return (
    <div>
      <div ref={stageRef} data-h={stageHeight} />
      <div ref={cardRef} data-h={cardHeight} />
      <output data-testid="fit">
        {fit.tier}:{fit.mode}:{String(fit.overflow)}
      </output>
    </div>
  );
}

/**
 * Tier-driven harness: the card is taller at tier 0 than after content hides,
 * which is how the real card shrinks when the stage escalates.
 */
function RerenderingHarness({ stageHeight }: { stageHeight: number }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const fit = useCardFit({
    active: true,
    cardKey: 'card-a',
    stageRef,
    cardRef,
    measure,
  });
  const cardHeight = fit.tier === 0 ? 700 : 550;

  return (
    <div>
      <div ref={stageRef} data-h={stageHeight} />
      <div ref={cardRef} data-h={cardHeight} />
      <output data-testid="fit">
        {fit.tier}:{fit.mode}:{String(fit.overflow)}
      </output>
    </div>
  );
}

describe('card fit rules', () => {
  it('reserves 24 px of breathing room and never returns a negative height', () => {
    expect(cardAvailableHeight(720)).toBe(696);
    expect(cardAvailableHeight(10)).toBe(0);
    expect(cardAvailableHeight(-5)).toBe(0);
  });

  it('picks the first tier whose natural height fits', () => {
    expect(chooseCardTier(600, [400, 500, 590])).toBe(0);
    expect(chooseCardTier(600, [700, 500, 590])).toBe(1);
    expect(chooseCardTier(600, [700, 640, 590])).toBe(2);
  });

  it('treats a missing measurement as "cannot fit" and defaults to tier 2', () => {
    expect(chooseCardTier(600, [null, undefined, 500])).toBe(2);
    expect(chooseCardTier(600, [])).toBe(2);
  });

  it('never hides content when the card owns a scrolling body', () => {
    expect(chooseCardTier(600, [700, 700, 700], true)).toBe(0);
    expect(cardFitMode(600, 700, 2, true)).toBe('fill');
  });

  it('fills the stage for a tall or compacted card and centres a short one', () => {
    expect(cardFitMode(600, 400, 0)).toBe('fill');
    expect(cardFitMode(600, 300, 0)).toBe('center');
    expect(cardFitMode(600, 100, 1)).toBe('fill');
    expect(cardFitMode(0, 100, 0)).toBe('center');
  });
});

describe('useCardFit', () => {
  it('starts centred at tier 0 and reports overflow', async () => {
    render(<Harness stageHeight={624} cardHeight={200} cardKey="card-a" />);
    await waitFor(() => expect(screen.getByTestId('fit').textContent).toBe('0:center:false'));
  });

  it('escalates one tier when the natural card overflows', async () => {
    render(<RerenderingHarness stageHeight={624} />);
    await waitFor(() => expect(screen.getByTestId('fit').textContent).toBe('1:fill:false'));
  });

  it('stops at tier 2 and reports the remaining overflow', async () => {
    render(<Harness stageHeight={624} cardHeight={700} cardKey="card-a" />);
    await waitFor(() => expect(screen.getByTestId('fit').textContent).toBe('2:fill:true'));
  });

  it('resets the tier when a different card opens', async () => {
    const { rerender } = render(<Harness stageHeight={624} cardHeight={700} cardKey="card-a" />);
    await waitFor(() => expect(screen.getByTestId('fit').textContent).toBe('2:fill:true'));

    rerender(<Harness stageHeight={624} cardHeight={200} cardKey="card-b" />);
    await waitFor(() => expect(screen.getByTestId('fit').textContent).toBe('0:center:false'));
  });

  it('returns to centre without a card and keeps the fill mode for a scrolling report', async () => {
    const { rerender } = render(<Harness stageHeight={624} cardHeight={700} cardKey="card-a" />);
    await waitFor(() => expect(screen.getByTestId('fit').textContent).toBe('2:fill:true'));

    rerender(<Harness stageHeight={624} cardHeight={200} cardKey="card-a" active={false} />);
    await waitFor(() => expect(screen.getByTestId('fit').textContent).toBe('2:center:false'));

    rerender(<Harness stageHeight={624} cardHeight={700} cardKey="card-b" scrollAllowed />);
    await waitFor(() => expect(screen.getByTestId('fit').textContent).toBe('0:fill:true'));
  });
});
