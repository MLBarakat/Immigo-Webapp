import { describe, expect, it } from 'vitest';
import { computePopoverPlacement, transformOriginFor, type AnchorRect } from '../helpPositioning';

const VIEWPORT = { left: 0, top: 0, width: 400, height: 800 };
const PANEL = { width: 288, height: 200 };

function anchor(left: number, top: number, width = 20, height = 20): AnchorRect {
  return { left, top, right: left + width, bottom: top + height };
}

describe('computePopoverPlacement (T-1.17 flip and shift at every edge)', () => {
  it('LTR, comfortably inside: left-aligned below the anchor, no flips', () => {
    const p = computePopoverPlacement(anchor(100, 300), PANEL, VIEWPORT, 'ltr');
    expect(p).toEqual({ top: 326, left: 100, flippedHorizontal: false, flippedVertical: false });
  });

  it('LTR, near the right edge: flips to right-aligned so the panel stays on screen', () => {
    const p = computePopoverPlacement(anchor(360, 300), PANEL, VIEWPORT, 'ltr');
    expect(p.flippedHorizontal).toBe(true);
    expect(p.left).toBe(380 - PANEL.width);
    expect(p.left + PANEL.width).toBeLessThanOrEqual(VIEWPORT.width - 10);
  });

  it('LTR, near the left edge: shifts to the left inset instead of flipping', () => {
    const p = computePopoverPlacement(anchor(2, 300), PANEL, VIEWPORT, 'ltr');
    expect(p.left).toBe(10);
    expect(p.flippedHorizontal).toBe(false);
  });

  it('RTL, room on the left: right-aligned below the anchor, no flips', () => {
    const p = computePopoverPlacement(anchor(350, 300), PANEL, VIEWPORT, 'rtl');
    expect(p.left).toBe(370 - PANEL.width);
    expect(p.flippedHorizontal).toBe(false);
  });

  it('RTL, near the right edge: shifts left so the panel does not run off the right side', () => {
    const p = computePopoverPlacement(anchor(375, 300), PANEL, VIEWPORT, 'rtl');
    expect(p.left + PANEL.width).toBeLessThanOrEqual(VIEWPORT.width - 10);
    expect(p.flippedHorizontal).toBe(false);
  });

  it('RTL, near the left edge: flips to left-aligned and clamps to the inset', () => {
    const p = computePopoverPlacement(anchor(2, 300), PANEL, VIEWPORT, 'rtl');
    expect(p.flippedHorizontal).toBe(true);
    expect(p.left).toBe(10);
  });

  it('near the bottom: flips above the anchor when there is no room below', () => {
    const p = computePopoverPlacement(anchor(100, 700), PANEL, VIEWPORT, 'ltr');
    expect(p.flippedVertical).toBe(true);
    expect(p.top).toBe(700 - PANEL.height - 6);
  });

  it('near the top: stays below and clamps to the top inset', () => {
    const p = computePopoverPlacement(anchor(100, 0, 20, 4), PANEL, VIEWPORT, 'ltr');
    expect(p.flippedVertical).toBe(false);
    expect(p.top).toBeGreaterThanOrEqual(10);
  });

  it('uses the visible viewport offset (on-screen keyboard), not the layout viewport', () => {
    const keyboardOpen = { left: 0, top: 100, width: 400, height: 400 };
    const p = computePopoverPlacement(anchor(100, 480, 20, 20), PANEL, keyboardOpen, 'ltr');
    expect(p.flippedVertical).toBe(true);
    expect(p.top).toBeGreaterThanOrEqual(keyboardOpen.top + 10);
  });
});

describe('transformOriginFor', () => {
  it('starts the open animation at the flipped edge', () => {
    expect(transformOriginFor({ top: 0, left: 0, flippedHorizontal: true, flippedVertical: true }, 'rtl')).toBe('right bottom');
    expect(transformOriginFor({ top: 0, left: 0, flippedHorizontal: true, flippedVertical: false }, 'ltr')).toBe('left top');
    expect(transformOriginFor({ top: 0, left: 0, flippedHorizontal: false, flippedVertical: false }, 'ltr')).toBe('center top');
  });
});
