// F-17 PLAN-REC-01 PR-08a: resolves the engine pool in stable bank order.
// The plan carries the resolved pool as item keys; the bank supplies the
// metadata the legacy selectors used (number, category, cluster).

import { getBank } from '../bankAdapter';
import type { BankItem, RecommendationPlan } from '../types';

export function planPoolItems(plan: RecommendationPlan): BankItem[] {
  const bankItems = getBank(plan.examFormat.testVersion).items;
  const poolIds = new Set(Object.keys(plan.items));
  if (poolIds.size === 0) return bankItems;
  const scoped = bankItems.filter((item) => poolIds.has(item.id));
  return scoped.length > 0 ? scoped : bankItems;
}
