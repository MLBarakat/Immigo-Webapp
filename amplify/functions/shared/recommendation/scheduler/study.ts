// F-17 PLAN-REC-01 PR-08a: Study scheduler.
// Ported from transcript/turn/focus.ts `selectFocusedStudyQuestion`. Study walks
// the focus pool in bank order and uses the ordered mode history as the
// lifetime-pass state, so closing the app does not restart coverage.

import type { BankItem, ReasonCode, SelectedItem, SelectNextItemInput } from '../types';
import { focusCycleState, focusedItems } from './focus';
import { planPoolItems } from './pool';

export function selectStudyItem(input: SelectNextItemInput): SelectedItem | null {
  const version = input.plan.examFormat.testVersion;
  const categoryIds = input.focus?.all ? [] : input.focus?.categoryIds ?? [];
  const pool = focusedItems(planPoolItems(input.plan), categoryIds, version)
    .slice()
    .sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
  if (pool.length === 0) return null;

  const state = focusCycleState(pool.map((item) => item.id), input.askedThisSessionIds);
  const next: BankItem = pool.find((item) =>
    !state.remaining.has(item.id) && item.id !== input.currentItemId)
    ?? pool.find((item) => !state.remaining.has(item.id))
    ?? pool[0];
  const reasonCode: ReasonCode = 'CATEGORY_NEW';
  return {
    itemId: next.id,
    bucket: 'new',
    reasonCode,
    cycleRestarted: state.cycleRestarted && state.remaining.size === 0,
  };
}
