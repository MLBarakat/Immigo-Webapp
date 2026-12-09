import { useState, type ReactNode } from 'react';
import { PanelLayoutProvider } from '../PanelLayoutProvider';
import type { PanelLayoutValue } from '../panelLayoutContext';
import { getDefaultValue, type DeviceClass } from '../../../utils/layout';

/**
 * Test-only layout provider. Production layout state lives in useWorkspaceLayout (App).
 * This harness keeps its own state so panel tests can drive toggles without the hook or storage.
 * Defaults come from the §3.5 table for the given device class at the tall bucket.
 */
export function PanelLayoutTestProvider({
  children,
  overrides = {},
  deviceClass = 'desktop',
}: {
  children: ReactNode;
  overrides?: Record<string, boolean>;
  deviceClass?: DeviceClass;
}): JSX.Element {
  const [saved, setSaved] = useState<Record<string, boolean>>(overrides);

  const valueOf = (key: string, state: Record<string, boolean>): boolean => {
    const stored = state[key];
    if (typeof stored === 'boolean') return stored;
    return getDefaultValue(deviceClass, 'tall', key) ?? false;
  };

  const value: PanelLayoutValue = {
    deviceClass,
    isOpen: (key) => valueOf(key, saved),
    toggle: (key) => setSaved((prev) => ({ ...prev, [key]: !valueOf(key, prev) })),
    setOpen: (key, open) => setSaved((prev) => ({ ...prev, [key]: open })),
  };

  return <PanelLayoutProvider value={value}>{children}</PanelLayoutProvider>;
}

/** Every layout key open, for tests that exercise panel content rather than defaults. */
export const ALL_PANELS_OPEN: Record<string, boolean> = {
  'left.open': true,
  'right.open': true,
  'left.performance': true,
  'left.knowledgeBank': true,
  'left.sessionAnalytics': true,
  'left.progress': true,
  'left.questionMastery': true,
  'left.dailyReports': true,
  'left.studyBank': true,
  'left.officialMedia': true,
  'right.recommendedNextStep': true,
  'right.learningModes': true,
  'right.learnHow': true,
  'right.questionBank': true,
  'right.learningProfile': true,
  'right.learningGoals': true,
  'right.focusAreas': true,
  'right.weeklyGoal': true,
  'right.controls': true,
};
