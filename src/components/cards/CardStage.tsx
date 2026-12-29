import {
  useCallback,
  useEffect,
  useRef,
} from 'react';
import type {
  ReactNode,
  RefObject,
} from 'react';
import { useCardFit } from '../../hooks/useCardFit';
import { CardStageContext } from './cardStageContext';
import type { CardStageState } from './cardStageContext';

interface CardStageProps {
  /** The event card; null shows the plain chat. */
  card: ReactNode | null;
  /** Resets the measured tier when the card identity changes. */
  cardKey?: string | null;
  /** The conversation behind the card. */
  chat: ReactNode;
  /** Esc is "Not now" only for cards that have a dismiss action. */
  onDismiss?: () => void;
  /** The Interview Report keeps its current body scroll (D-7). */
  scrollAllowed?: boolean;
  /** Focus returns here when the card closes. */
  composerRef?: RefObject<HTMLTextAreaElement>;
  /** Test seam forwarded to `useCardFit`. */
  measure?: (element: HTMLElement) => number;
}

/**
 * Plan v4 §6 C-1/C-4: every card renders in the chat stage above the composer.
 * A compact card fills the stage; a short card is centred over a blurred chat.
 * The chat is inert and hidden from assistive tech in both modes, focus moves
 * to the card heading and Esc dismisses when the card offers "Not now".
 */
export function CardStage({
  card,
  cardKey = null,
  chat,
  onDismiss,
  scrollAllowed = false,
  composerRef,
  measure,
}: CardStageProps): JSX.Element {
  const stageRef = useRef<HTMLElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const chatRef = useRef<HTMLDivElement>(null);
  const hadCardRef = useRef(false);
  const isOpen = Boolean(card);
  const fit = useCardFit({
    active: isOpen,
    cardKey,
    stageRef,
    cardRef,
    scrollAllowed,
    measure,
  });

  const state: CardStageState = {
    tier: fit.tier,
    mode: isOpen ? fit.mode : 'center',
    scrollAllowed,
  };

  useEffect(() => {
    const chatElement = chatRef.current;
    if (!chatElement) return undefined;
    chatElement.inert = isOpen;
    return () => {
      chatElement.inert = false;
    };
  }, [isOpen]);

  // Heading focus on open and composer focus on close, including when one card
  // replaces another (the new heading always wins).
  useEffect(() => {
    if (isOpen) {
      const heading = cardRef.current?.querySelector<HTMLElement>('[data-card-heading]');
      heading?.focus();
    } else if (hadCardRef.current) {
      composerRef?.current?.focus();
    }
    hadCardRef.current = isOpen;
  }, [cardKey, composerRef, isOpen]);

  const handleKeyDown = useCallback((event: KeyboardEvent) => {
    if (!isOpen || event.key !== 'Escape' || !onDismiss) return;
    event.preventDefault();
    event.stopPropagation();
    onDismiss();
  }, [isOpen, onDismiss]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;
    stage.addEventListener('keydown', handleKeyDown);
    return () => stage.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  // Every open card blurs the chat behind it, centred or filling the stage, so
  // no card leaves a readable chat showing around its edges.
  const blurred = isOpen;

  return (
    <CardStageContext.Provider value={state}>
      <section
        ref={stageRef}
        data-testid="card-stage"
        data-mode={isOpen ? state.mode : 'none'}
        data-tier={state.tier}
        data-overflow={isOpen ? String(fit.overflow) : 'false'}
        className="card-stage relative flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <div
          ref={chatRef}
          data-testid="card-stage-chat"
          aria-hidden={isOpen ? true : undefined}
          style={blurred ? { filter: 'blur(6px) saturate(0.9)' } : undefined}
          className="flex min-h-0 flex-1 flex-col overflow-hidden transition-[filter] duration-200 motion-reduce:transition-none"
        >
          {chat}
        </div>

        {blurred && (
          <div
            data-testid="card-stage-scrim"
            aria-hidden="true"
            className="absolute inset-0 z-card bg-deep-navy/30"
            style={{ backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' }}
          />
        )}

        {isOpen && (
          <div
            data-testid="card-stage-cardwrap"
            className={`absolute inset-0 z-card flex min-h-0 justify-center p-3 ${
              state.mode === 'fill' ? 'items-stretch' : 'items-center'
            }`}
          >
            <div
              ref={cardRef}
              data-testid="card-stage-card"
              className={`flex min-h-0 w-full flex-col ${
                state.mode === 'fill' ? 'h-full max-w-none' : 'max-h-full max-w-[540px]'
              }`}
            >
              {card}
            </div>
          </div>
        )}
      </section>
    </CardStageContext.Provider>
  );
}
