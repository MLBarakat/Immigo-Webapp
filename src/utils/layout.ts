/**
 * §3.5 First-visit defaults — deterministic, per device class and height bucket.
 * Applied only per key that has no saved value; never after the learner has
 * customized that key; never on resize after first render of a session.
 */

import type { WorkspaceLayout } from '../types/settings';

export type DeviceClass = 'desktop' | 'mobile';
export type HeightBucket = 'tall' | 'short' | 'mobile' | 'veryShort';

/** Panel content height thresholds (§3.5 table). */
export const HEIGHT_BUCKET_THRESHOLDS = {
  desktopTall: 780,
  desktopShortMin: 560,
  desktopShortMax: 779,
  veryShortMax: 559,
} as const;

export interface LayoutDefaults {
  left: Record<string, boolean>;
  right: Record<string, boolean>;
}

/**
 * Pure function: returns the §3.5 default layout for a device class × height bucket.
 * No DOM access — fully unit-testable.
 */
export function computeDefaultLayout(
  deviceClass: DeviceClass,
  heightBucket: HeightBucket,
): LayoutDefaults {
  const left: Record<string, boolean> = { 'left.collapsed': false };
  const right: Record<string, boolean> = { 'right.collapsed': false };

  if (deviceClass === 'mobile') {
    // Mobile (any height): Performance only; Knowledge Bank closed; all subsections closed.
    left['left.performance'] = true;
    left['left.knowledgeBank'] = false;
    left['left.sessionAnalytics'] = false;
    left['left.questionMastery'] = false;
    left['left.masteryDetails'] = false;
    left['left.dailyReports'] = false;
    left['left.studyBank'] = false;
    left['left.officialMedia'] = false;

    right['right.recommendedNextStep'] = true;
    right['right.learningModes'] = false;
    right['right.questionBank'] = false;
    right['right.learningProfile'] = false;
    right['right.learningGoals'] = false;
    right['right.controls'] = false;

    if (heightBucket === 'veryShort') {
      left['left.performance'] = false;
      right['right.recommendedNextStep'] = false;
    }
    return { left, right };
  }

  // Desktop
  const isTall = heightBucket === 'tall';

  if (isTall) {
    // Desktop tall ≥ 780px: Performance, Knowledge Bank, Session Analytics, Question Mastery summary open;
    // Mastery details, Daily Reports, Study Bank, Media closed.
    left['left.performance'] = true;
    left['left.knowledgeBank'] = true;
    left['left.sessionAnalytics'] = true;
    left['left.questionMastery'] = true;
    left['left.masteryDetails'] = false;
    left['left.dailyReports'] = false;
    left['left.studyBank'] = false;
    left['left.officialMedia'] = false;

    right['right.recommendedNextStep'] = true;
    right['right.learningModes'] = true;
    right['right.questionBank'] = true;
    right['right.learningProfile'] = false;
    right['right.learningGoals'] = false;
    right['right.controls'] = false;
  } else {
    // Desktop short 560–779px: Performance, Knowledge Bank; all subsections closed.
    left['left.performance'] = true;
    left['left.knowledgeBank'] = true;
    left['left.sessionAnalytics'] = false;
    left['left.questionMastery'] = false;
    left['left.masteryDetails'] = false;
    left['left.dailyReports'] = false;
    left['left.studyBank'] = false;
    left['left.officialMedia'] = false;

    right['right.recommendedNextStep'] = true;
    right['right.learningModes'] = true;
    right['right.questionBank'] = false;
    right['right.learningProfile'] = false;
    right['right.learningGoals'] = false;
    right['right.controls'] = false;
  }

  return { left, right };
}

/** Read the panel content height bucket once (viewport content height minus app header). */
export function readHeightBucket(): HeightBucket {
  if (typeof window === 'undefined') return 'short';
  const panelHeight = window.visualViewport?.height ?? window.innerHeight;
  if (panelHeight < HEIGHT_BUCKET_THRESHOLDS.veryShortMax) return 'veryShort';
  if (panelHeight >= HEIGHT_BUCKET_THRESHOLDS.desktopTall) return 'tall';
  if (panelHeight >= HEIGHT_BUCKET_THRESHOLDS.desktopShortMin) return 'short';
  return 'mobile';
}

/** Convert LayoutDefaults to WorkspaceLayout shape (v=1, desktop/mobile maps). */
export function layoutDefaultsToWorkspace(defaults: LayoutDefaults): WorkspaceLayout {
  return {
    v: 1,
    desktop: { ...defaults.left },
    mobile: { ...defaults.right },
  };
}
