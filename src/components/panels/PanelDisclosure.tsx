import { useId, type ReactNode } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { HelpPopover, type HelpPopoverStructuredContent } from '../help/HelpPopover';
import { closeAllHelpPopovers } from '../help/helpPopoverRegistry';
import { useDirection } from '../../hooks/useDirection';
import { IDENTITY_ICONS, type IdentityKey } from '../../constants/iconRegistry';
import { usePanelLayout } from './panelLayoutContext';

/** Help trigger shown beside a panel header. The trigger is a sibling of the toggle, never inside it. */
export interface PanelHelp {
  label: string;
  title: string;
  structured: HelpPopoverStructuredContent;
}

export interface PanelDisclosureProps {
  /** Layout key read and written through the panel layout context (§3.4). Never `key`. */
  layoutKey: string;
  title: string;
  iconKey: IdentityKey;
  headingLevel: 2 | 3;
  help?: PanelHelp;
  stickyHeader?: boolean;
  surfaceClassName: string;
  /** Opaque background matching the surface, applied while the header is sticky. */
  headerSurfaceClassName: string;
  titleClassName: string;
  iconClassName: string;
  bodyClassName: string;
  testIdPrefix: 'panel-section' | 'panel-subsection';
  /** Rendered below the header only while collapsed (§5 W-6). Never inside the toggle. */
  collapsedPreview?: ReactNode;
  children: ReactNode;
}

/**
 * Shared disclosure used by PanelSection and PanelSubsection.
 *
 * Structure: <section> → header <div> holding <h2|h3><button aria-expanded>…</button></h2> and,
 * as a sibling, the help trigger. Clicking help never toggles. Body content is mounted only while open.
 */
export function PanelDisclosure({
  layoutKey,
  title,
  iconKey,
  headingLevel,
  help,
  stickyHeader = false,
  surfaceClassName,
  headerSurfaceClassName,
  titleClassName,
  iconClassName,
  bodyClassName,
  testIdPrefix,
  collapsedPreview,
  children,
}: PanelDisclosureProps): JSX.Element {
  const direction = useDirection();
  const { isOpen, toggle } = usePanelLayout();
  const open = isOpen(layoutKey);
  const titleId = useId();
  // Stable per layout key so a collapsed preview can point aria-controls at the body.
  const contentId = `panel-body-${layoutKey}`;
  const Icon = IDENTITY_ICONS[iconKey];
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const rowDirection = direction === 'rtl' ? 'flex-row-reverse' : 'flex-row';

  return (
    <section aria-labelledby={titleId} data-testid={`${testIdPrefix}-${layoutKey}`} className={surfaceClassName}>
      <div className={`flex items-center gap-1 ${stickyHeader ? `sticky top-0 z-panelHeader ${headerSurfaceClassName}` : ''}`}>
        <Heading className="min-w-0 flex-1">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={open ? contentId : undefined}
            onClick={() => {
              closeAllHelpPopovers();
              toggle(layoutKey);
            }}
            className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-start hover:bg-immigo-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-art-blue-500 ${rowDirection}`}
          >
            <span className={`flex min-w-0 items-center gap-1.5 ${rowDirection}`}>
              <Icon className={`shrink-0 ${iconClassName}`} aria-hidden="true" />
              <span id={titleId} className={titleClassName}>{title}</span>
            </span>
            {open ? (
              <ChevronUp className="h-3.5 w-3.5 shrink-0 text-immigo-gray-500" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-immigo-gray-500" aria-hidden="true" />
            )}
          </button>
        </Heading>
        {help && (
          <HelpPopover label={help.label} title={help.title} structured={help.structured} />
        )}
      </div>
      {!open && collapsedPreview && (
        <div data-testid={`${testIdPrefix}-preview-${layoutKey}`} className="mt-1">
          {collapsedPreview}
        </div>
      )}
      {open && (
        <div id={contentId} data-testid={`${testIdPrefix}-body-${layoutKey}`} className={bodyClassName}>
          {children}
        </div>
      )}
    </section>
  );
}
