// F-17 PLAN-REC-01 PR-08a: Practice scheduler.
// Ported from transcript/turn/focus.ts `selectFocusedPracticeQuestion`. The
// lifetime pass and rolling topic diversity are unchanged. D-05 defers the new
// interleaved review slots to PR-13, so this PR keeps the legacy pass exactly.

import type { BankItem, ReasonCode, SelectedItem, SelectNextItemInput } from '../types';
import {
  chooseDiverseCandidate,
  PRACTICE_DIVERSITY_WINDOW,
  STRICT_DIVERSITY,
  type DiversityScope,
} from './diversity';
import { focusCycleState, focusedItems } from './focus';
import { planPoolItems } from './pool';
import { shuffleWithSeed } from './seededRandom';

export function selectPracticeItem(input: SelectNextItemInput): SelectedItem | null {
  const version = input.plan.examFormat.testVersion;
  const categoryIds = input.focus?.all ? [] : input.focus?.categoryIds ?? [];
  const pool = focusedItems(planPoolItems(input.plan), categoryIds, version);
  if (pool.length === 0) return null;

  const state = focusCycleState(pool.map((item) => item.id), input.askedThisSessionIds);
  let candidates = pool.filter((item) =>
    !state.remaining.has(item.id) && item.id !== input.currentItemId);
  if (candidates.length === 0) {
    candidates = pool.filter((item) => !state.remaining.has(item.id));
  }

  const reasonCode: ReasonCode = 'CATEGORY_NEW';
  if (candidates.length === 0) {
    // A one-question focus cannot avoid repeating the current item; surface the
    // cycle notice instead of getting stuck.
    const fallback = pool.filter((item) => item.id !== input.currentItemId);
    const items = fallback.length > 0 ? fallback : pool;
    const picked: BankItem = input.seed
      ? shuffleWithSeed(items, input.seed)[0]
      : items[Math.floor(Math.random() * items.length)];
    return {
      itemId: picked.id,
      bucket: 'new',
      reasonCode,
      cycleRestarted: true,
    };
  }

  const window = input.askedThisSessionIds.slice(-(PRACTICE_DIVERSITY_WINDOW[version] - 1));
  const history = window
    .map((id) => pool.find((item) => item.id === id))
    .filter((item): item is BankItem => Boolean(item));
  const scope: DiversityScope = {
    version,
    history,
    scopeSize: PRACTICE_DIVERSITY_WINDOW[version],
    activeConstraints: STRICT_DIVERSITY,
  };
  const ordered = input.seed ? shuffleWithSeed(candidates, input.seed) : candidates;
  const choice = chooseDiverseCandidate(ordered, scope);
  const picked = choice ? choice.item : ordered[0];
  return {
    itemId: picked.id,
    bucket: 'new',
    reasonCode,
    cycleRestarted: state.cycleRestarted,
  };
}
