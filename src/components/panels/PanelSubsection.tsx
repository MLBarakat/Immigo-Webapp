import { useCallback, useId, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { HelpPopover } from '../help/HelpPopover';
import { useDirection } from '../../hooks/useDirection';
import { IDENTITY_ICONS, type IdentityKey } from '../../constants/iconRegistry';

interface PanelSubsectionProps {
  /** Layout key used to persist expansion state via useWorkspaceLayout (§3.4). */
  key: string;
  /** Visible subsection title. */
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

export function PanelSubsection({
  key: sectionKey,
  title,
  iconKey,
  helpLabel,
  helpTitle,
  helpBody,
  children,
  className,
}: PanelSubsectionProps): JSX.Element {
  const direction = useDirection();
  const [isOpen, setIsOpen] = useState(true);
  const contentId = useId();
  const Icon = IDENTITY_ICONS[iconKey];

  const toggle = useCallback(() => setIsOpen((prev) => !prev), []);

  return (
    <section
      className={`shrink-0 rounded-xl p-2.5 shadow-sm border border-immigo-gray-200 bg-star-white dark:border-gray-700 dark:bg-gray-800 ${className ?? ''}`}
      data-testid={`panel-subsection-${sectionKey}`}
    >
      <button
        type="button"
        onClick={toggle}
        aria-expanded={isOpen}
        aria-controls={contentId}
        className={`w-full shrink-0 flex items-center justify-between gap-2 px-1 py-1.5 text-xs font-bold uppercase tracking-widest text-immigo-gray-600 hover:bg-immigo-gray-50 transition-colors dark:bg-gray-800 ${direction === 'rtl' ? 'flex-row-reverse' : 'flex-row'}`}
      >
        <div className={`flex items-center gap-1.5 ${direction === 'rtl' ? 'flex-row-reverse' : 'flex-row'}`}>
          <Icon className="w-3.5 h-3.5 shrink-0 text-art-blue-600 dark:text-art-blue-200" aria-hidden="true" />
          <span className="text-xs font-semibold text-deep-navy dark:text-gray-100">{title}</span>
        </div>
        {isOpen ? (
          <ChevronUp className="w-3 h-3 text-immigo-gray-500" />
        ) : (
          <ChevronDown className="w-3 h-3 text-immigo-gray-500" />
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
          className="mt-1.5 pt-1 border-t border-immigo-gray-200 dark:border-gray-700"
        >
          {children}
        </div>
      )}
    </section>
  );
}
