import { createContext, useContext } from 'react';
import type { DeviceClass } from '../../utils/layout';

/**
 * Layout state for the workspace panels (§3.4). Provided once by App from
 * useWorkspaceLayout. Panel primitives read expansion from here and never keep
 * their own expansion state.
 */
export interface PanelLayoutValue {
  /** Device class whose layout map is active (desktop ≥ 768px, mobile < 768px). */
  deviceClass: DeviceClass;
  /** Effective open state: saved value, else the §3.5 default. */
  isOpen: (key: string) => boolean;
  /** Toggle one layout key on the active device class. */
  toggle: (key: string) => void;
  /** Set one layout key explicitly (used by collapsed-rail shortcuts). */
  setOpen: (key: string, open: boolean) => void;
}

export const PanelLayoutContext = createContext<PanelLayoutValue | null>(null);

/** Reads the panel layout. Throws when no provider is present, so a missing provider is never silent. */
export function usePanelLayout(): PanelLayoutValue {
  const value = useContext(PanelLayoutContext);
  if (!value) {
    throw new Error('usePanelLayout must be used inside a PanelLayoutProvider.');
  }
  return value;
}
