import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'iframe',
  'object',
  'embed',
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

// Safari (and Firefox on macOS) do not focus a button when it is pressed, so a
// modal opened by a click would see <body> as the "previously focused" element
// and could never return focus to its trigger. Remember the last pressed
// control so it can be used as the fallback.
let lastPressedControl: HTMLElement | null = null;
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', event => {
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>('button, a[href], [role="button"]') : null;
    lastPressedControl = target;
  }, true);
}

// Open traps, oldest first. Only the last one (the topmost modal) handles Tab
// and reclaims focus, so stacked modals never fight each other.
const openTraps: HTMLElement[] = [];

export function useFocusTrap(active: boolean, externalRef?: RefObject<HTMLDivElement>) {
  const internalRef = useRef<HTMLDivElement>(null);
  const containerRef = externalRef ?? internalRef;
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!active) {
      return;
    }

    // Save previous focus
    const activeElement = document.activeElement as HTMLElement | null;
    previousFocusRef.current = (!activeElement || activeElement === document.body) && lastPressedControl?.isConnected
      ? lastPressedControl
      : activeElement;

    const container = containerRef.current;
    if (!container) return;
    openTraps.push(container);

    // Focus the container itself or the first focusable element inside it initially
    // We'll rely on the components to set initial focus if needed, or we can just focus the first element
    const focusableElements = container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);

    if (focusableElements.length > 0) {
      focusableElements[0].focus();
    }

    const isTopmost = () => openTraps[openTraps.length - 1] === container;

    // Another component (for example a card stage restoring focus) can move
    // focus out from under an open modal. Pull it back while we are on top.
    // The check is deferred one tick: a close handler may focus its trigger
    // just before deactivating the trap, and that must not be undone.
    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target as Node | null;
      if (!target || container.contains(target)) return;
      window.setTimeout(() => {
        const current = document.activeElement;
        if (!isTopmost() || !container.isConnected) return;
        if (current && container.contains(current)) return;
        const first = container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)[0];
        (first ?? container).focus();
      }, 0);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !isTopmost()) return;

      const focusableElements = container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);

      if (focusableElements.length === 0) return;

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      if (e.shiftKey) {
        // Shift + Tab
        if (document.activeElement === firstElement || document.activeElement === container) {
          e.preventDefault();
          lastElement?.focus();
        }
      } else {
        // Tab
        if (document.activeElement === lastElement) {
          e.preventDefault();
          firstElement?.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('focusin', handleFocusIn);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('focusin', handleFocusIn);
      const index = openTraps.lastIndexOf(container);
      if (index !== -1) openTraps.splice(index, 1);
      // Restore previous focus
      if (previousFocusRef.current) {
        previousFocusRef.current.focus();
      }
    };
  }, [active, containerRef]);

  return containerRef;
}
