import type { ReactNode } from 'react';
import { PanelLayoutContext, type PanelLayoutValue } from './panelLayoutContext';

/** Supplies the panel layout to every panel primitive below it. App owns the value. */
export function PanelLayoutProvider({ value, children }: { value: PanelLayoutValue; children: ReactNode }): JSX.Element {
  return <PanelLayoutContext.Provider value={value}>{children}</PanelLayoutContext.Provider>;
}
