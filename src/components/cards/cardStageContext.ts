import { createContext, useContext } from 'react';

/**
 * Plan v4 §6 C-1: the stage publishes its live fit result so the card shell can
 * hide `data-p` content at tier 1 and tier 2. The context lives in its own file
 * so the stage component keeps a single component export.
 */

export type CardStageTier = 0 | 1 | 2;
export type CardStageMode = 'fill' | 'center';

export interface CardStageState {
  tier: CardStageTier;
  mode: CardStageMode;
  scrollAllowed: boolean;
}

export const DEFAULT_CARD_STAGE_STATE: CardStageState = {
  tier: 0,
  mode: 'center',
  scrollAllowed: false,
};

export const CardStageContext = createContext<CardStageState>(DEFAULT_CARD_STAGE_STATE);

/**
 * A card rendered outside the stage (isolated tests) keeps the full tier-0
 * body.
 */
export function useCardStageState(): CardStageState {
  return useContext(CardStageContext);
}
