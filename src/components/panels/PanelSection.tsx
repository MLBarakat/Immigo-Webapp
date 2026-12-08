import { useCallback, useId, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { HelpPopover } from '../help/HelpPopover';
import { useDirection } from '../../hooks/useDirection';
import { IDENTITY_ICONS, type IdentityKey } from '../../constants/iconRegistry';

interface PanelSectionProps {
  /** Layout key used to persist expansion state via useWorkspaceLayout (§3.4). */
  key: string;
  /** Visible section title. */
  title: string;
  /** Registry identity icon key rendered beside the title. */
  iconKey: IdentityKey;
  /** Optional localized help label/title rendered as a help slot in the header. */
  helpLabel?: string;
  helpTitle?: string;
  helpBody?: string;
  children: React.ReactNode;
  className?: string;
}

export function PanelSection({
  key: sectionKey,
  title,
  iconKey,
  helpLabel,
  helpTitle,
  helpBody,
  children,
  className,
}: PanelSectionProps): JSX.Element {
  const direction = useDirection();
  const [isOpen, setIsOpen] = useState(true);
  const contentId = useId();
  const Icon = IDENTITY_ICONS[iconKey];

  const toggle = useCallback(() => setIsOpen((prev) => !prev), []);

  return (
    <section
      className={`shrink-0 rounded-2xl p-3 gap-3 border border-immigo-gray-200 bg-art-blue-50 dark:border-gray-700 dark:bg-art-blue-900/10 ${className ?? ''}`}
      data-testid={`panel-section-${sectionKey}`}
    >
      <button
        type="button"
        onClick={toggle}
        aria-expanded={isOpen}
        aria-controls={contentId}
        className={`w-full shrink-0 flex items-center justify-between gap-2 px-4 py-2 text-xs font-bold uppercase tracking-widest text-immigo-gray-600 hover:bg-immigo-gray-50 transition-colors dark:bg-art-blue-900/20 ${direction === 'rtl' ? 'flex-row-reverse' : 'flex-row'}`}
      >
        <div className={`flex items-center gap-1.5 ${direction === 'rtl' ? 'flex-row-reverse' : 'flex-row'}`}>
          <Icon className="w-4 h-4 shrink-0 text-art-blue-600 dark:text-art-blue-200" aria-hidden="true" />
          <span className="text-xs font-semibold text-deep-navy dark:text-gray-100">{title}</span>
        </div>
        {isOpen ? (
          <ChevronUp className="w-3.5 h-3.5 text-immigo-gray-500" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 text-immigo-gray-500" />
        )}
        {helpLabel && helpTitle && helpBody && (
          <HelpPopover label={helpLabel} title={helpTitle}>
            <p>{helpBody}</p>
          </HelpPopover>
        )}
      </button>
      {isOpen && (
        <div
          id={contentId}
          className="mt-2 pt-2 border-t border-immigo-gray-200 dark:border-gray-700"
        >
          {children}
        </div>
      )}
    </section>
  );
}
