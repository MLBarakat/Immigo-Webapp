import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CircleHelp, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useDirection } from '../../hooks/useDirection';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import useMediaQuery from '../../hooks/useMediaQuery';
import { registerHelpPopover } from './helpPopoverRegistry';
import {
  computePopoverPlacement,
  transformOriginFor,
  type VisibleViewport,
} from './helpPositioning';

export interface HelpPopoverOption {
  label: string;
  meaning: string;
}

export interface HelpPopoverStructuredContent {
  purpose?: string;
  options?: HelpPopoverOption[];
  whenToUse?: string;
  goodToKnow?: string;
}

interface HelpPopoverProps {
  /** Accessible label for the trigger, e.g. "About Learning Modes". */
  label: string;
  /** Heading shown inside the popover or sheet. */
  title: string;
  /** Plain help text, rendered as one block. Prefer `structured`. */
  children?: ReactNode;
  /** Structured content: purpose, options, when to use it, good to know. */
  structured?: HelpPopoverStructuredContent;
}

/** Visible viewport in layout coordinates. Uses visualViewport when present (on-screen keyboard aware). */
function readVisibleViewport(): VisibleViewport {
  const visual = window.visualViewport;
  if (visual) {
    return { left: visual.offsetLeft, top: visual.offsetTop, width: visual.width, height: visual.height };
  }
  return {
    left: 0,
    top: 0,
    width: document.documentElement.clientWidth,
    height: document.documentElement.clientHeight,
  };
}

interface HelpBodyLabels {
  options: string;
  whenToUse: string;
  goodToKnow: string;
}

function HelpBody({
  structured,
  children,
  labels,
  textClass,
  headingClass,
}: {
  structured?: HelpPopoverStructuredContent;
  children?: ReactNode;
  labels: HelpBodyLabels;
  textClass: string;
  headingClass: string;
}): JSX.Element {
  if (!structured) {
    return <div className={textClass}>{children}</div>;
  }
  const { purpose, options, whenToUse, goodToKnow } = structured;
  return (
    <>
      {purpose && <p className={textClass}>{purpose}</p>}
      {options && options.length > 0 && (
        <>
          <p className={headingClass}>{labels.options}</p>
          {options.map((option) => (
            <div key={option.label} className="ms-1.5 space-y-0.5">
              <p className={`${textClass} text-deep-navy dark:text-gray-100`}>{option.label}</p>
              <p className="text-[10px] text-immigo-gray-500 dark:text-gray-400">{option.meaning}</p>
            </div>
          ))}
        </>
      )}
      {whenToUse && (
        <>
          <p className={headingClass}>{labels.whenToUse}</p>
          <p className={textClass}>{whenToUse}</p>
        </>
      )}
      {goodToKnow && (
        <>
          <p className={headingClass}>{labels.goodToKnow}</p>
          <p className={`${textClass} text-immigo-gray-500 dark:text-gray-400`}>{goodToKnow}</p>
        </>
      )}
    </>
  );
}

/**
 * Contextual help affordance (§3.2).
 *
 * Desktop (≥ 768px): portal-rendered popover, placed in useLayoutEffect (no first-paint jump),
 * with flip and shift in the visible viewport, recomputed on scroll, resize, visualViewport
 * resize and content size change.
 * Mobile (< 768px): portal bottom sheet with a scrim, a focus trap and body scroll lock.
 *
 * Close rules: Escape and the close button close and return focus to the trigger; an outside
 * click closes without moving focus; a modal opening, or a panel or section collapsing, closes
 * it too (helpPopoverRegistry).
 */
export function HelpPopover({ label, title, children, structured }: HelpPopoverProps): JSX.Element {
  const { t } = useTranslation('conversation');
  const direction = useDirection();
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const contentId = useId();
  const sheetRef = useFocusTrap(open && !isDesktop);

  const labels: HelpBodyLabels = {
    options: t('workspace.help.optionsLabel'),
    whenToUse: t('workspace.help.whenToUseLabel'),
    goodToKnow: t('workspace.help.goodToKnowLabel'),
  };
  const closeLabel = t('workspace.help.closeLabel');

  const placeDesktopPanel = useCallback(() => {
    const trigger = triggerRef.current;
    const panel = panelRef.current;
    if (!trigger || !panel) return;
    const rect = trigger.getBoundingClientRect();
    const placement = computePopoverPlacement(
      { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right },
      { width: panel.offsetWidth, height: panel.offsetHeight },
      readVisibleViewport(),
      direction,
    );
    panel.style.top = `${placement.top}px`;
    panel.style.left = `${placement.left}px`;
    panel.style.transformOrigin = transformOriginFor(placement, direction);
  }, [direction]);

  // Placement before paint: no first-frame jump.
  useLayoutEffect(() => {
    if (!open || !isDesktop) return;
    placeDesktopPanel();

    const onMove = () => placeDesktopPanel();
    document.addEventListener('scroll', onMove, { capture: true, passive: true });
    window.addEventListener('resize', onMove);
    window.visualViewport?.addEventListener('resize', onMove);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(onMove);
    if (panelRef.current) observer?.observe(panelRef.current);

    return () => {
      document.removeEventListener('scroll', onMove, { capture: true });
      window.removeEventListener('resize', onMove);
      window.visualViewport?.removeEventListener('resize', onMove);
      observer?.disconnect();
    };
  }, [open, isDesktop, placeDesktopPanel]);

  const closeWithoutFocus = useCallback(() => setOpen(false), []);

  // Registered so a modal opening or a panel or section collapsing closes this popover.
  useEffect(() => {
    if (!open) return undefined;
    return registerHelpPopover(closeWithoutFocus);
  }, [open, closeWithoutFocus]);

  // Escape closes and returns focus to the trigger. An outside click closes and leaves focus where the user put it.
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      if (sheetRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [open, sheetRef]);

  // Body scroll lock while the mobile sheet is open.
  useEffect(() => {
    if (!open || isDesktop) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open, isDesktop]);

  const closeWithFocus = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  const trigger = (
    <button
      ref={triggerRef}
      type="button"
      aria-label={label}
      aria-expanded={open}
      aria-haspopup="dialog"
      aria-controls={open ? contentId : undefined}
      onClick={() => setOpen((value) => !value)}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-art-blue-600"
    >
      <span className="flex h-7 w-7 items-center justify-center rounded-full text-immigo-gray-500 hover:bg-immigo-gray-100 hover:text-art-blue-600 dark:text-gray-400 dark:hover:bg-gray-700">
        <CircleHelp className="h-4 w-4" aria-hidden="true" />
      </span>
    </button>
  );

  const desktopPanel = (
    <div
      ref={panelRef}
      id={contentId}
      role="dialog"
      aria-label={title}
      data-help-popover=""
      dir={direction}
      className="fixed z-popover mt-2 w-72 max-w-sm rounded-xl border border-immigo-gray-200 bg-star-white p-3 shadow-lg dark:border-gray-700 dark:bg-gray-800"
    >
      <div className="mb-1 flex items-center justify-between gap-2">
        <h3 className="text-xs font-bold text-deep-navy dark:text-gray-100">{title}</h3>
        <button type="button" onClick={closeWithFocus} aria-label={closeLabel} className="rounded p-0.5 text-immigo-gray-500 hover:text-art-red-600">
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
      <div className="max-h-[60vh] space-y-1.5 overflow-y-auto text-[11px] leading-snug text-immigo-gray-600 dark:text-gray-300">
        <HelpBody
          structured={structured}
          labels={labels}
          textClass="text-[11px] leading-snug"
          headingClass="mt-1 text-[10px] font-semibold uppercase tracking-wider text-immigo-gray-500 dark:text-gray-400"
        >
          {children}
        </HelpBody>
      </div>
    </div>
  );

  const mobileSheet = (
    <div
      ref={sheetRef}
      id={contentId}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-help-popover=""
      dir={direction}
      onClick={(event) => event.stopPropagation()}
      className="max-h-[70vh] w-full overflow-y-auto rounded-t-2xl bg-star-white p-4 pb-[env(safe-area-inset-bottom)] shadow-xl dark:bg-gray-800"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-deep-navy dark:text-gray-100">{title}</h3>
        <button type="button" onClick={closeWithFocus} aria-label={closeLabel} className="flex h-11 w-11 items-center justify-center rounded text-immigo-gray-500 hover:text-art-red-600">
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <div className="space-y-2 text-xs leading-snug text-immigo-gray-600 dark:text-gray-300">
        <HelpBody
          structured={structured}
          labels={labels}
          textClass="text-xs leading-snug"
          headingClass="mt-1 text-[10px] font-semibold uppercase tracking-wider text-immigo-gray-500 dark:text-gray-400"
        >
          {children}
        </HelpBody>
      </div>
    </div>
  );

  if (isDesktop) {
    return (
      <span className="relative ms-auto inline-flex">
        {trigger}
        {open && createPortal(desktopPanel, document.body)}
      </span>
    );
  }

  return (
    <span className="relative ms-auto inline-flex">
      {trigger}
      {open &&
        createPortal(
          <div className="fixed inset-0 z-popover flex items-end justify-center bg-deep-navy/40" role="presentation" onClick={closeWithoutFocus}>
            {mobileSheet}
          </div>,
          document.body,
        )}
    </span>
  );
}
