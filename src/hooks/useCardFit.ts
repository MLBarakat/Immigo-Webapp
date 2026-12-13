import { useCallback, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

/**
 * Plan v4 §6 C-1: the card stage measures the card's natural height against the
 * available stage height and picks a content tier and a fill/centre mode.
 *
 * The pure helpers below are exported so the tier and mode rules can be tested
 * from mocked heights without a real layout engine.
 */

export type CardFitTier = 0 | 1 | 2;
export type CardFitMode = 'fill' | 'center';

export interface CardFitResult {
  tier: CardFitTier;
  mode: CardFitMode;
  overflow: boolean;
}

const INITIAL_FIT: CardFitResult = { tier: 0, mode: 'center', overflow: false };

/** A = stage height − 24 px of breathing room (asset `card-stage-and-fit`). */
export function cardAvailableHeight(stageHeight: number): number {
  return Math.max(0, stageHeight - 24);
}

/**
 * Picks the tightest tier that still fits. `heights` are the natural card
 * heights measured at tier 0, 1 and 2 respectively. A missing measurement is
 * treated as "cannot fit at that tier".
 */
export function chooseCardTier(
  available: number,
  heights: readonly (number | null | undefined)[],
  scrollAllowed = false,
): CardFitTier {
  if (scrollAllowed) return 0;
  for (let tier = 0; tier <= 2; tier += 1) {
    const height = heights[tier];
    if (typeof height === 'number' && Number.isFinite(height) && height <= available) {
      return tier as CardFitTier;
    }
  }
  return 2;
}

/** The card fills the stage at tier > 0 or when it is at least 55% of it. */
export function cardFitMode(
  available: number,
  cardHeight: number,
  tier: CardFitTier,
  scrollAllowed = false,
): CardFitMode {
  if (scrollAllowed) return 'fill';
  if (tier > 0) return 'fill';
  if (available <= 0) return 'center';
  return cardHeight >= available * 0.55 ? 'fill' : 'center';
}

export interface UseCardFitOptions {
  /** False when no card is mounted; the stage keeps the chat visible. */
  active: boolean;
  /** Changing the key resets the tier before measuring the next card. */
  cardKey: string | null;
  stageRef: RefObject<HTMLElement>;
  cardRef: RefObject<HTMLElement>;
  /** The Interview Report is the one card allowed to scroll its body. */
  scrollAllowed?: boolean;
  /**
   * Test seam. Defaults to `getBoundingClientRect().height`; jsdom returns 0
   * for layout, so component tests can supply deterministic measurements.
   */
  measure?: (element: HTMLElement) => number;
}

export interface UseCardFitResult extends CardFitResult {
  /** Increments when the stage is resized so callers can remeasure. */
  revision: number;
}

function sameFit(a: CardFitResult, b: CardFitResult): boolean {
  return a.tier === b.tier && a.mode === b.mode && a.overflow === b.overflow;
}

export function useCardFit({
  active,
  cardKey,
  stageRef,
  cardRef,
  scrollAllowed = false,
  measure,
}: UseCardFitOptions): UseCardFitResult {
  const [fit, setFit] = useState<CardFitResult>(INITIAL_FIT);
  const [revision, setRevision] = useState(0);
  const lastKeyRef = useRef<string | null>(cardKey);
  const measureElement = useCallback(
    (element: HTMLElement) => (measure ? measure(element) : element.getBoundingClientRect().height),
    [measure],
  );

  // The measurement runs from a microtask (and from the ResizeObserver
  // callback), never synchronously inside an effect body, so a remeasure that
  // agrees with the current fit does not cascade renders.
  const measureNow = useCallback(() => {
    if (!active) {
      setFit(current => (current.mode === 'center' && !current.overflow
        ? current
        : { ...current, mode: 'center', overflow: false }));
      return;
    }
    const stage = stageRef.current;
    const card = cardRef.current;
    if (!stage || !card) return;

    // A different card starts at tier 0 so the previous card's compact state
    // never leaks into the next one.
    if (cardKey !== lastKeyRef.current) {
      lastKeyRef.current = cardKey;
      setFit(INITIAL_FIT);
      // The effect below runs again when the tier changes, so the new card is
      // measured after it renders its tier-0 body.
      return;
    }

    const available = cardAvailableHeight(measureElement(stage));
    const cardHeight = measureElement(card);

    setFit((current) => {
      if (scrollAllowed) {
        const next: CardFitResult = {
          tier: 0,
          mode: 'fill',
          overflow: available > 0 && cardHeight > available,
        };
        return sameFit(current, next) ? current : next;
      }

      // The most-constrained tier that still fits is tried one step at a time
      // so hiding content is a real layout change, not a guess.
      if (available > 0 && cardHeight > available && current.tier < 2) {
        return {
          tier: (current.tier + 1) as CardFitTier,
          mode: 'fill',
          overflow: false,
        };
      }

      const next: CardFitResult = {
        tier: current.tier,
        mode: cardFitMode(available, cardHeight, current.tier),
        overflow: available > 0 && cardHeight > available,
      };
      return sameFit(current, next) ? current : next;
    });
  }, [active, cardKey, cardRef, measureElement, scrollAllowed, stageRef]);

  // Re-measure after mount, when the card changes and after each tier change.
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) measureNow();
    });
    return () => {
      cancelled = true;
    };
  }, [active, cardKey, fit.tier, measureNow, scrollAllowed]);

  // A real browser resizes remeasure immediately from the observer callback.
  // The test environment has no layout engine, so a no-op observer is enough.
  useEffect(() => {
    if (!active) return undefined;
    const stage = stageRef.current;
    const card = cardRef.current;
    const Observer = globalThis.ResizeObserver;
    if (typeof Observer === 'undefined') return undefined;
    const observer = new Observer(() => {
      setRevision(current => current + 1);
      measureNow();
    });
    if (stage) observer.observe(stage);
    if (card) observer.observe(card);
    return () => observer.disconnect();
  }, [active, cardRef, measureNow, stageRef]);

  return { tier: fit.tier, mode: fit.mode, overflow: fit.overflow, revision };
}
