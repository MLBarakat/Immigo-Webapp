import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { CircleHelp, X } from 'lucide-react';
import { useDirection } from '../../hooks/useDirection';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import useMediaQuery from '../../hooks/useMediaQuery';

interface HelpPopoverOption {
  label: string;
  meaning: string;
}

interface HelpPopoverStructuredContent {
  purpose?: string;
  options?: HelpPopoverOption[];
  whenToUse?: string;
  goodToKnow?: string;
}

interface HelpPopoverProps {
  /** Accessible label for the "?" trigger, e.g. "About Learning Modes". */
  label: string;
  /** Heading shown inside the popover / sheet. */
  title: string;
  /** Legacy: localized help content rendered as a single block. */
  children?: ReactNode;
  /** New: structured content slots (title, purpose, options, when-to-use, good-to-know). */
  structured?: HelpPopoverStructuredContent;
}

/**
 * Contextual help affordance for right-panel cards (§3.2).
 *
 * Desktop: portal-rendered anchored popover with flip/shift collision handling,
 * recomputed on scroll/resize/visualViewport/content size changes.
 * Mobile (< 768px): portal bottom sheet with scrim, focus trap, safe-area padding.
 * Escape and outside click close; focus returns to the trigger.
 *
 * Uses the app breakpoint (useMediaQuery '(min-width: 768px)') — never window.innerWidth.
 */
export function HelpPopover({
  label,
  title,
  children,
  structured,
}: HelpPopoverProps): JSX.Element {
  const direction = useDirection();
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const resizeObserverRef = useRef<ResizeObserver | null>(null);
  const contentId = useId();
  const sheetRef = useFocusTrap(open && !isDesktop);

  const content = structured ?? { purpose: children as string };

  const positionPopover = useCallback(() => {
    const trigger = triggerRef.current;
    const panel = panelRef.current;
    if (!trigger || !panel) return;
    const rect = trigger.getBoundingClientRect();

    // Default: below the trigger, aligned to the trigger edge.
    let top = rect.bottom + 6;
    let left = direction === 'rtl' ? rect.right - panel.offsetWidth : rect.left;
    let flipHorizontal = false;
    let flipVertical = false;

    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    // Horizontal flip/shift
    if (direction === 'rtl') {
      if (left < 0) {
        left = rect.left;
        flipHorizontal = true;
      }
      if (left + panel.offsetWidth > viewportWidth) {
        left = Math.max(10, viewportWidth - panel.offsetWidth - 10);
      }
    } else {
      if (left + panel.offsetWidth > viewportWidth) {
        left = rect.right - panel.offsetWidth;
        flipHorizontal = true;
      }
      if (left < 0) left = 10;
    }

    // Vertical flip: if no room below, try above.
    if (top + panel.offsetHeight > viewportHeight && rect.top - panel.offsetHeight - 6 > 0) {
      top = rect.top - panel.offsetHeight - 6;
      flipVertical = true;
    }
    if (top < 0) top = 10;

    panel.style.position = 'fixed';
    panel.style.top = `${top}px`;
    panel.style.left = `${left}px`;
    panel.style.zIndex = '55';
    panel.style.transformOrigin = `${flipHorizontal ? (direction === 'rtl' ? 'right' : 'left') : 'center'} ${flipVertical ? 'bottom' : 'top'}`;
  }, [direction]);

  useEffect(() => {
    if (!open) return;
    positionPopover();

    const handleScroll = () => positionPopover();
    const handleResize = () => positionPopover();
    const handleVisualViewportResize = () => positionPopover();

    document.addEventListener('scroll', handleScroll, { capture: true, passive: true });
    window.addEventListener('resize', handleResize);
    window.visualViewport?.addEventListener('resize', handleVisualViewportResize);

    // Recompute when content size changes.
    const panel = panelRef.current;
    if (panel) {
      resizeObserverRef.current = new ResizeObserver(() => {
        positionPopover();
      });
      resizeObserverRef.current.observe(panel);
    }

    return () => {
      document.removeEventListener('scroll', handleScroll, { capture: true });
      window.removeEventListener('resize', handleResize);
      window.visualViewport?.removeEventListener('resize', handleVisualViewportResize);
      resizeObserverRef.current?.disconnect();
      resizeObserverRef.current = null;
    };
  }, [open, positionPopover]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleOutsideClick);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [open]);

  const close = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  const trigger = (
    <button
      ref={triggerRef}
      type="button"
      aria-label={label}
      aria-expanded={open}
      aria-controls={contentId}
      onClick={() => setOpen((value) => !value)}
      className="flex h-7 w-7 items-center justify-center rounded-full text-immigo-gray-500 hover:bg-immigo-gray-100 hover:text-art-blue-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-art-blue-600 dark:text-gray-400 dark:hover:bg-gray-700"
    >
      <CircleHelp className="h-4 w-4" aria-hidden="true" />
    </button>
  );

  const popoverContent = (
    <div
      ref={panelRef}
      id={contentId}
      role="dialog"
      aria-label={title}
      dir={direction}
      className="z-popover mt-2 w-72 max-w-sm rounded-xl border border-immigo-gray-200 bg-star-white p-3 shadow-lg dark:border-gray-700 dark:bg-gray-800"
    >
      <div className="mb-1 flex items-center justify-between gap-2">
        <h3 className="text-xs font-bold text-deep-navy dark:text-gray-100">{title}</h3>
        <button type="button" onClick={close} aria-label="Close" className="rounded p-0.5 text-immigo-gray-500 hover:text-art-red-600">
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
      <div className="max-h-[60vh] overflow-y-auto space-y-1.5 text-[11px] leading-snug text-immigo-gray-600 dark:text-gray-300">
        {structured ? (
          <>
            {structured
              ? content.purpose && (
                <p className="text-[11px] leading-snug">{content.purpose}</p>
              )
              : content.purpose}
            {content.options?.length && (
              <>
                <p className="mt-1 text-[10px] font-semibold text-immigo-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Options
                </p>
                {content.options.map((option, index) => (
                  <div key={index} className="ml-1.5 space-y-0.5">
                    <p className="text-[11px] text-deep-navy dark:text-gray-100">{option.label}</p>
                    <p className="text-[10px] text-immigo-gray-500 dark:text-gray-400">{option.meaning}</p>
                  </div>
                ))}
              </>
            )}
            {content.whenToUse && (
              <>
                <p className="mt-1 text-[10px] font-semibold text-immigo-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  When to use it
                </p>
                <p className="text-[11px] leading-snug">{content.whenToUse}</p>
              </>
            )}
            {content.goodToKnow && (
              <>
                <p className="mt-1 text-[10px] font-semibold text-immigo-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Good to know
                </p>
                <p className="text-[11px] leading-snug text-immigo-gray-500 dark:text-gray-400">{content.goodToKnow}</p>
              </>
            )}
          </>
        ) : (
          <p className="text-[11px] leading-snug">{children}</p>
        )}
      </div>
    </div>
  );

  const sheetContent = (
    <div
      ref={sheetRef}
      id={contentId}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      dir={direction}
      className="max-h-[70vh] w-full overflow-y-auto rounded-t-2xl bg-star-white p-4 pb-[env(safe-area-inset-bottom)] shadow-xl dark:bg-gray-800"
      onClick={(event) => event.stopPropagation()}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-deep-navy dark:text-gray-100">{title}</h3>
        <button type="button" onClick={close} aria-label="Close" className="rounded p-1 text-immigo-gray-500 hover:text-art-red-600">
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <div className="space-y-2 text-xs leading-snug text-immigo-gray-600 dark:text-gray-300">
        {structured ? (
          <>
            {structured
              ? content.purpose && (
                <p className="text-xs leading-snug">{content.purpose}</p>
              )
              : content.purpose}
            {content.options?.length && (
              <>
                <p className="mt-1 text-[10px] font-semibold text-immigo-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Options
                </p>
                {content.options.map((option, index) => (
                  <div key={index} className="ml-1 space-y-0.5">
                    <p className="text-xs text-deep-navy dark:text-gray-100">{option.label}</p>
                    <p className="text-[10px] text-immigo-gray-500 dark:text-gray-400">{option.meaning}</p>
                  </div>
                ))}
              </>
            )}
            {content.whenToUse && (
              <>
                <p className="mt-1 text-[10px] font-semibold text-immigo-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  When to use it
                </p>
                <p className="text-xs leading-snug">{content.whenToUse}</p>
              </>
            )}
            {content.goodToKnow && (
              <>
                <p className="mt-1 text-[10px] font-semibold text-immigo-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Good to know
                </p>
                <p className="text-xs leading-snug text-immigo-gray-500 dark:text-gray-400">{content.goodToKnow}</p>
              </>
            )}
          </>
        ) : (
          <p className="text-xs leading-snug">{children}</p>
        )}
      </div>
    </div>
  );

  if (isDesktop) {
    return (
      <span className="relative ms-auto inline-flex">
        {trigger}
        {open && createPortal(popoverContent, document.body)}
      </span>
    );
  }

  return (
    <span className="relative ms-auto inline-flex">
      {trigger}
      {open && createPortal(
        <div className="fixed inset-0 z-popover flex items-end justify-center bg-deep-navy/40" role="presentation" onClick={close}>
          {sheetContent}
        </div>,
        document.body,
      )}
    </span>
  );
}
