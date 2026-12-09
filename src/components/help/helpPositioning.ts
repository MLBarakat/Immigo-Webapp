/**
 * Pure placement for an anchored help popover (§3.2). No DOM access, so flip and shift
 * can be tested at every viewport edge, in both directions.
 *
 * Coordinates are in layout-viewport space for `position: fixed`. The visible viewport
 * is passed in (visualViewport when present), so an open on-screen keyboard shifts the
 * popover into the visible area.
 */

export interface AnchorRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface PanelSize {
  width: number;
  height: number;
}

export interface VisibleViewport {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface PopoverPlacement {
  top: number;
  left: number;
  flippedHorizontal: boolean;
  flippedVertical: boolean;
}

const GAP = 6;
const EDGE = 10;

export function computePopoverPlacement(
  anchor: AnchorRect,
  panel: PanelSize,
  viewport: VisibleViewport,
  direction: 'ltr' | 'rtl',
): PopoverPlacement {
  const viewportLeft = viewport.left + EDGE;
  const viewportRight = viewport.left + viewport.width - EDGE;
  const viewportTop = viewport.top + EDGE;
  const viewportBottom = viewport.top + viewport.height - EDGE;

  let flippedHorizontal = false;
  let left = direction === 'rtl' ? anchor.right - panel.width : anchor.left;

  if (direction === 'rtl') {
    // Start edge is the right side: prefer right-aligned; flip to left-aligned when it would leave the viewport on the left.
    if (left < viewportLeft) {
      left = anchor.left;
      flippedHorizontal = true;
    }
    if (left + panel.width > viewportRight) {
      left = viewportRight - panel.width;
    }
  } else {
    // Start edge is the left side: prefer left-aligned; flip to right-aligned when it would leave on the right.
    if (left + panel.width > viewportRight) {
      left = anchor.right - panel.width;
      flippedHorizontal = true;
    }
    if (left < viewportLeft) {
      left = viewportLeft;
    }
  }
  if (left < viewportLeft) left = viewportLeft;

  let top = anchor.bottom + GAP;
  let flippedVertical = false;
  if (top + panel.height > viewportBottom && anchor.top - panel.height - GAP > viewportTop) {
    top = anchor.top - panel.height - GAP;
    flippedVertical = true;
  }
  if (top < viewportTop) top = viewportTop;

  return { top, left, flippedHorizontal, flippedVertical };
}

/** Transform origin that matches the placement, so the open animation starts at the anchor. */
export function transformOriginFor(placement: PopoverPlacement, direction: 'ltr' | 'rtl'): string {
  const horizontal = placement.flippedHorizontal ? (direction === 'rtl' ? 'right' : 'left') : 'center';
  const vertical = placement.flippedVertical ? 'bottom' : 'top';
  return `${horizontal} ${vertical}`;
}
