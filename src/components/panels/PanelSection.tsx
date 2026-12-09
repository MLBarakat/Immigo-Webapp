import type { ReactNode } from 'react';
import type { IdentityKey } from '../../constants/iconRegistry';
import { PanelDisclosure, type PanelHelp } from './PanelDisclosure';

interface PanelSectionProps {
  /** Layout key for expansion state (§3.4), e.g. `left.performance`. */
  layoutKey: string;
  title: string;
  /** Identity icon from IDENTITY_ICONS. */
  iconKey: IdentityKey;
  /** Heading level for the title; defaults to h2. */
  headingLevel?: 2 | 3;
  help?: PanelHelp;
  /** Keep the header visible while the panel's own list scrolls. */
  stickyHeader?: boolean;
  children: ReactNode;
  className?: string;
}

/** Level 1 main section (§3.1): pale-blue region, rounded-2xl. */
export function PanelSection({
  layoutKey,
  title,
  iconKey,
  headingLevel = 2,
  help,
  stickyHeader = false,
  children,
  className,
}: PanelSectionProps): JSX.Element {
  return (
    <PanelDisclosure
      layoutKey={layoutKey}
      title={title}
      iconKey={iconKey}
      headingLevel={headingLevel}
      help={help}
      stickyHeader={stickyHeader}
      testIdPrefix="panel-section"
      surfaceClassName={`shrink-0 rounded-2xl border border-immigo-gray-200 bg-art-blue-50 p-3 dark:border-gray-700 dark:bg-art-blue-900/10 ${className ?? ''}`}
      titleClassName="text-xs font-bold uppercase tracking-widest text-immigo-gray-600 dark:text-gray-200"
      iconClassName="h-4 w-4 text-art-blue-600 dark:text-art-blue-200"
      bodyClassName="mt-2 border-t border-immigo-gray-200 pt-2 dark:border-gray-700"
    >
      {children}
    </PanelDisclosure>
  );
}
