import type { ReactNode } from 'react';
import type { IdentityKey } from '../../constants/iconRegistry';
import { PanelDisclosure, type PanelHelp } from './PanelDisclosure';

interface PanelSubsectionProps {
  /** Layout key for expansion state (§3.4), e.g. `left.studyBank`. */
  layoutKey: string;
  title: string;
  /** Identity icon from IDENTITY_ICONS. */
  iconKey: IdentityKey;
  /** Heading level for the title; defaults to h3 (nested under a section). */
  headingLevel?: 2 | 3;
  help?: PanelHelp;
  stickyHeader?: boolean;
  /** Rendered below the header only while collapsed (§5 W-6). */
  collapsedPreview?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** Level 2 subsection (§3.1): white surface with a 1px tonal border, rounded-xl. */
export function PanelSubsection({
  layoutKey,
  title,
  iconKey,
  headingLevel = 3,
  help,
  stickyHeader = false,
  collapsedPreview,
  children,
  className,
}: PanelSubsectionProps): JSX.Element {
  return (
    <PanelDisclosure
      layoutKey={layoutKey}
      title={title}
      iconKey={iconKey}
      headingLevel={headingLevel}
      help={help}
      stickyHeader={stickyHeader}
      collapsedPreview={collapsedPreview}
      testIdPrefix="panel-subsection"
      surfaceClassName={`shrink-0 rounded-xl border border-immigo-gray-200 bg-star-white p-2.5 dark:border-gray-700 dark:bg-gray-800 ${className ?? ''}`}
      headerSurfaceClassName="rounded-t-xl bg-star-white dark:bg-gray-800"
      titleClassName="text-xs font-semibold text-deep-navy dark:text-gray-100"
      iconClassName="h-3.5 w-3.5 text-art-blue-600 dark:text-art-blue-200"
      bodyClassName="mt-1 flex flex-col gap-2"
    >
      {children}
    </PanelDisclosure>
  );
}
