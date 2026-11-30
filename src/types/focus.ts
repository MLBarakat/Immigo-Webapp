import type { FocusAreaSelection } from '../components/FocusAreaCombobox';

/** Practice/Study focus onboarding shown before the first question of a mode. */
export interface FocusOnboardingState {
  mode: 'practice' | 'study';
  /** F-17 PR-14b: a server suggestion pre-selected locally, never saved by itself. */
  suggestedFocus?: FocusAreaSelection | null;
  submitting: boolean;
  error: string | null;
}
