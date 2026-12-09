/**
 * Close-all signal for contextual help (§3.2 close rules).
 *
 * Open help popovers register a close function. They close when:
 * - a panel section or panel collapses (PanelDisclosure and App call closeAllHelpPopovers),
 * - a modal dialog (aria-modal="true") is added to the page (observed here),
 * - Escape or an outside click happens (handled inside each popover).
 *
 * Help sheets themselves are marked with data-help-popover and never count as a modal.
 */

type Closer = () => void;

const closers = new Set<Closer>();
let modalObserver: MutationObserver | null = null;

/** Registers an open popover. Returns the unregister function. */
export function registerHelpPopover(close: Closer): () => void {
  closers.add(close);
  ensureModalObserver();
  return () => {
    closers.delete(close);
  };
}

/** Closes every open help popover without moving focus. */
export function closeAllHelpPopovers(): void {
  for (const close of [...closers]) close();
}

function isHelpSheet(element: Element): boolean {
  return element.closest('[data-help-popover]') !== null;
}

function isBlockingModal(element: Element): boolean {
  if (element.getAttribute('aria-modal') === 'true' && !isHelpSheet(element)) return true;
  return Array.from(element.querySelectorAll('[aria-modal="true"]')).some((modal) => !isHelpSheet(modal));
}

function ensureModalObserver(): void {
  if (modalObserver || typeof MutationObserver === 'undefined' || typeof document === 'undefined') return;
  modalObserver = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of Array.from(record.addedNodes)) {
        if (node instanceof Element && isBlockingModal(node)) {
          closeAllHelpPopovers();
          return;
        }
      }
    }
  });
  modalObserver.observe(document.body, { childList: true, subtree: true });
}
