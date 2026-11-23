import type { SimulationMode } from '../context/conversationContextTypes';

/**
 * A one-day, per-account marker that the first-run welcome just handed the
 * learner into a Learning Mode. It lets a refresh (or a failed session start)
 * recover the deterministic onboarding continuation instead of falling back to
 * the returning-user AI banner. The date keeps yesterday's handoff from
 * resurfacing; once a session starts, the marker is cleared.
 */
export interface OnboardingHandoff {
  mode: SimulationMode;
  skipped: boolean;
  /** Account-local session date (`YYYY-MM-DD`). */
  date: string;
}

const KEY_PREFIX = 'immigo-onboarding-handoff:';

export function onboardingHandoffKey(userId: string): string {
  return `${KEY_PREFIX}${userId}`;
}

function isSimulationMode(value: unknown): value is SimulationMode {
  return value === 'standard' || value === 'practice' || value === 'study';
}

export function writeOnboardingHandoff(userId: string, handoff: OnboardingHandoff): void {
  if (!userId) return;
  try {
    localStorage.setItem(onboardingHandoffKey(userId), JSON.stringify(handoff));
  } catch {
    // Storage unavailable. The caller still owns its in-memory handoff.
  }
}

export function readOnboardingHandoff(
  userId: string,
  localDate: string,
): OnboardingHandoff | null {
  if (!userId || !localDate) return null;
  try {
    const raw = localStorage.getItem(onboardingHandoffKey(userId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const record = parsed as Record<string, unknown>;
    if (
      record.date !== localDate
      || typeof record.skipped !== 'boolean'
      || !isSimulationMode(record.mode)
    ) {
      return null;
    }
    return { mode: record.mode, skipped: record.skipped, date: localDate };
  } catch {
    return null;
  }
}

export function clearOnboardingHandoff(userId: string): void {
  if (!userId) return;
  try {
    localStorage.removeItem(onboardingHandoffKey(userId));
  } catch {
    // Best effort only.
  }
}
