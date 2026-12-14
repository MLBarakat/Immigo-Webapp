/**
 * §3.4 / §3.5 workspace layout model.
 *
 * - Keys are positive: `left.open` / `right.open` (desktop only; mobile uses tabs).
 * - Layout state is `{ v: 1, desktop: {...}, mobile: {...} }`; each device class
 *   reads and writes only its own map.
 * - Saved values are the only values stored. Defaults (§3.5) are merged at read
 *   time per key and never persisted.
 * - Unknown keys and non-boolean values are dropped on read and on write.
 */

import type { WorkspaceLayout, WorkspaceLayoutDevice } from '../types/settings';

export type DeviceClass = 'desktop' | 'mobile';
export type HeightBucket = 'tall' | 'short' | 'compact' | 'veryShort';

export const LAYOUT_VERSION = 1;
/** Maximum serialized size of the layout column payload (matches the DB check constraint). */
export const LAYOUT_MAX_BYTES = 4096;

/** Panel-level open keys. Desktop only. */
export const LAYOUT_OPEN_KEYS: readonly string[] = ['left.open', 'right.open'];

/** Section and subsection keys, valid on both device classes. */
export const LAYOUT_SECTION_KEYS: readonly string[] = [
  'left.performance',
  'left.knowledgeBank',
  'left.sessionAnalytics',
  'left.progress',
  'left.questionMastery',
  'left.questionMastery.details',
  'left.dailyReports',
  'left.studyBank',
  'left.officialMedia',
  'right.recommendedNextStep',
  'right.learningModes',
  'right.learnHow',
  'right.questionBank',
  'right.learningProfile',
  'right.learningGoals',
  'right.focusAreas',
  'right.weeklyGoal',
  'right.controls',
];

/** Panel content height thresholds (§3.5 table). */
export const HEIGHT_BUCKET_THRESHOLDS = {
  tallMin: 780,
  shortMin: 640,
  compactMin: 560,
} as const;

export interface LayoutDefaults {
  left: Record<string, boolean>;
  right: Record<string, boolean>;
}

export function isAllowedLayoutKey(deviceClass: DeviceClass, key: string): boolean {
  if (LAYOUT_SECTION_KEYS.includes(key)) return true;
  return deviceClass === 'desktop' && LAYOUT_OPEN_KEYS.includes(key);
}

/** Keep only allowed keys with boolean values. Never throws. */
export function normalizeLayoutDevice(deviceClass: DeviceClass, raw: unknown): WorkspaceLayoutDevice {
  const out: WorkspaceLayoutDevice = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === 'boolean' && isAllowedLayoutKey(deviceClass, key)) {
      out[key] = value;
    }
  }
  return out;
}

/** Normalize a write patch for one device class (drops disallowed keys and non-booleans). */
export function normalizeLayoutPatch(deviceClass: DeviceClass, patch: Record<string, unknown>): WorkspaceLayoutDevice {
  return normalizeLayoutDevice(deviceClass, patch);
}

/**
 * The one shared parser for `user_settings.workspace_layout` (D-5).
 * Accepts a parsed object or its JSON text. Returns a validated layout or null.
 * Never throws.
 */
export function parseWorkspaceLayout(raw: unknown): WorkspaceLayout | null {
  try {
    let value: unknown = raw;
    if (typeof raw === 'string') {
      if (raw.length === 0 || raw.length > LAYOUT_MAX_BYTES) return null;
      value = JSON.parse(raw);
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const obj = value as Record<string, unknown>;
    if (obj.v !== LAYOUT_VERSION) return null;
    return {
      v: LAYOUT_VERSION,
      desktop: normalizeLayoutDevice('desktop', obj.desktop),
      mobile: normalizeLayoutDevice('mobile', obj.mobile),
    };
  } catch {
    return null;
  }
}

/** Serialized byte length of a layout (UTF-8). */
export function layoutByteLength(layout: WorkspaceLayout): number {
  return new TextEncoder().encode(JSON.stringify(layout)).length;
}

/**
 * Pure function: returns the §3.5 default layout for a device class × height bucket.
 * Desktop panels default to open. Mobile has no open keys.
 * Very short desktop (< 560px) closes Performance and Recommended Next Step.
 */
export function computeDefaultLayout(deviceClass: DeviceClass, heightBucket: HeightBucket): LayoutDefaults {
  const left: Record<string, boolean> = {};
  const right: Record<string, boolean> = {};

  if (deviceClass === 'mobile') {
    // Mobile (any height): Performance only; Knowledge Bank closed; all subsections closed.
    left['left.performance'] = heightBucket !== 'veryShort';
    left['left.knowledgeBank'] = false;
    left['left.sessionAnalytics'] = false;
    left['left.progress'] = false;
    left['left.questionMastery'] = false;
    left['left.dailyReports'] = false;
    left['left.studyBank'] = false;
    left['left.officialMedia'] = false;

    right['right.recommendedNextStep'] = heightBucket !== 'veryShort';
    right['right.learningModes'] = false;
    // §4.5: the one new subsection that stays open inside a collapsed section.
    right['right.learnHow'] = true;
    right['right.questionBank'] = false;
    right['right.learningProfile'] = false;
    right['right.learningGoals'] = false;
    right['right.focusAreas'] = false;
    right['right.weeklyGoal'] = false;
    right['right.controls'] = false;

    return { left, right };
  }

  left['left.open'] = true;
  right['right.open'] = true;

  if (heightBucket === 'tall') {
    // Desktop tall ≥ 780px.
    left['left.performance'] = true;
    left['left.knowledgeBank'] = true;
    left['left.sessionAnalytics'] = true;
    // Progress is open; Coverage stays collapsed because its preview bar is visible.
    left['left.progress'] = true;
    left['left.questionMastery'] = false;
    left['left.dailyReports'] = false;
    left['left.studyBank'] = false;
    left['left.officialMedia'] = false;

    right['right.recommendedNextStep'] = true;
    right['right.learningModes'] = true;
    right['right.learnHow'] = true;
    right['right.questionBank'] = true;
    right['right.learningProfile'] = false;
    right['right.learningGoals'] = false;
    right['right.focusAreas'] = true;
    right['right.weeklyGoal'] = true;
    right['right.controls'] = false;
    return { left, right };
  }

  // Desktop short 560–779px, and very short (< 560px) with the two tall-only rows closed.
  const isVeryShort = heightBucket === 'veryShort';
  left['left.performance'] = !isVeryShort;
  left['left.knowledgeBank'] = true;
  left['left.sessionAnalytics'] = false;
  left['left.progress'] = false;
  left['left.questionMastery'] = false;
  left['left.dailyReports'] = false;
  left['left.studyBank'] = false;
  left['left.officialMedia'] = false;

  right['right.recommendedNextStep'] = !isVeryShort;
  // Compact (560–639px): Learning Modes starts collapsed so every header fits without panel scroll (owner decision, 2026-12-09).
  right['right.learningModes'] = heightBucket !== 'compact';
  right['right.learnHow'] = true;
  right['right.questionBank'] = false;
  right['right.learningProfile'] = false;
  right['right.learningGoals'] = false;
  right['right.focusAreas'] = false;
  right['right.weeklyGoal'] = false;
  right['right.controls'] = false;

  return { left, right };
}

/** Default value for one key on one device class, or undefined when the key has none. */
export function getDefaultValue(
  deviceClass: DeviceClass,
  heightBucket: HeightBucket,
  key: string,
): boolean | undefined {
  const defaults = computeDefaultLayout(deviceClass, heightBucket);
  const map = key.startsWith('left.') ? defaults.left : defaults.right;
  return map[key];
}

/** Map a viewport content height to a bucket (pure; no DOM access). */
export function heightBucketForHeight(height: number): HeightBucket {
  if (height >= HEIGHT_BUCKET_THRESHOLDS.tallMin) return 'tall';
  if (height >= HEIGHT_BUCKET_THRESHOLDS.shortMin) return 'short';
  if (height >= HEIGHT_BUCKET_THRESHOLDS.compactMin) return 'compact';
  return 'veryShort';
}

/** Read the height bucket once. Callers must keep the result for the whole mount. */
export function readHeightBucket(): HeightBucket {
  if (typeof window === 'undefined') return 'short';
  return heightBucketForHeight(window.visualViewport?.height ?? window.innerHeight);
}
