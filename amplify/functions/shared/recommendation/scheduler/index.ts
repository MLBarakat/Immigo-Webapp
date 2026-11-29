// F-17 PLAN-REC-01 PR-08a: the scheduler entry point for selectNextItem.
// Mode dispatch only; each mode's selection rules live in its own module.

import type { SelectedItem, SelectNextItemInput } from '../types';
import { selectPracticeItem } from './practice';
import { selectStandardItem } from './standard';
import { selectStudyItem } from './study';

export function selectNextItem(input: SelectNextItemInput): SelectedItem | null {
  switch (input.mode) {
    case 'standard':
      return selectStandardItem(input);
    case 'practice':
      return selectPracticeItem(input);
    case 'study':
      return selectStudyItem(input);
    default:
      return null;
  }
}
