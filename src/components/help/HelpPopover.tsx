import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { CircleHelp, X } from 'lucide-react';
import { useDirection } from '../../hooks/useDirection';
import { useFocusTrap } from '../../hooks/useFocusTrap';

interface HelpPopoverProps {
  /** Accessible label for the "?" trigger, e.g. "About Learning Modes". */
  label: string;
  /** Heading shown inside the popover / sheet. */
  title: string;
  /** Localized help content. */
  children: ReactNode;
}

/**
 * Contextual help affordance for a right-panel card.
 *
 * Desktop: a non-modal anchored popover (z-popover, max-w-sm).
 * Mobile (< sm): a bottom sheet with a scrim and a focus trap.
 * Escape and outside click close it; focus returns to the "?" trigger.
 */
export function HelpPopover({ label, title, children }: HelpPopoverProps): JSX.Element {
  const direction = useDirection();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const contentId = useId();
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 640;
  const sheetRef = useFocusTrap(open && isMobile);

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

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <span className="relative ms-auto inline-flex">
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => setOpen(value => !value)}
        className="flex h-7 w-7 items-center justify-center rounded-full text-immigo-gray-500 hover:bg-immigo-gray-100 hover:text-art-blue-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-art-blue-600 dark:text-gray-400 dark:hover:bg-gray-700"
      >
        <CircleHelp className="h-4 w-4" aria-hidden="true" />
      </button>

      {open && !isMobile && (
        <div
          ref={panelRef}
          id={contentId}
          role="dialog"
          aria-label={title}
          dir={direction}
          className="absolute end-0 top-full z-popover mt-2 w-72 max-w-sm rounded-xl border border-immigo-gray-200 bg-star-white p-3 shadow-lg dark:border-gray-700 dark:bg-gray-800"
        >
          <div className="mb-1 flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-deep-navy dark:text-gray-100">{title}</h3>
            <button type="button" onClick={close} aria-label="Close" className="rounded p-0.5 text-immigo-gray-500 hover:text-art-red-600">
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="space-y-1.5 text-[11px] leading-snug text-immigo-gray-600 dark:text-gray-300">{children}</div>
        </div>
      )}

      {open && isMobile && (
        <div className="fixed inset-0 z-popover flex items-end justify-center bg-deep-navy/40" role="presentation" onClick={close}>
          <div
            ref={sheetRef}
            id={contentId}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            dir={direction}
            className="max-h-[70vh] w-full overflow-y-auto rounded-t-2xl bg-star-white p-4 pb-[env(safe-area-inset-bottom)] shadow-xl dark:bg-gray-800"
            onClick={event => event.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-deep-navy dark:text-gray-100">{title}</h3>
              <button type="button" onClick={close} aria-label="Close" className="rounded p-1 text-immigo-gray-500 hover:text-art-red-600">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="space-y-2 text-xs leading-snug text-immigo-gray-600 dark:text-gray-300">{children}</div>
          </div>
        </div>
      )}
    </span>
  );
}
