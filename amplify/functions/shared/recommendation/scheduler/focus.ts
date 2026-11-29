// F-17 PLAN-REC-01 PR-08a: focus pools and lifetime-pass state for the engine.
// Ported from transcript/turn/focus.ts so Practice and Study parity survives
// legacy retirement. IDs and aliases are version-specific and unchanged.

import { getBank } from '../bankAdapter';
import type { BankItem, TestVersion } from '../types';

const LEGACY_PRINCIPLES_ID = 'principles-of-american-democracy';
const PRINCIPLES_ID_2020 = 'principles-of-american-government';

export const FOCUS_CATEGORY_IDS: Record<TestVersion, readonly string[]> = {
  '2008': [
    LEGACY_PRINCIPLES_ID,
    'system-of-government',
    'rights-and-responsibilities',
    'colonial-period-and-independence',
    '1800s',
    'recent-history',
    'geography',
    'symbols',
    'holidays',
  ],
  '2020': [
    PRINCIPLES_ID_2020,
    'system-of-government',
    'rights-and-responsibilities',
    'colonial-period-and-independence',
    '1800s',
    'recent-history',
    'symbols',
    'holidays',
  ],
};

const CATEGORY_ID_ALIASES: Readonly<Record<string, string>> = {
  'the-1800s': '1800s',
  'recent-american-history': 'recent-history',
};

const LEGACY_TITLE_ALIASES: Readonly<Record<string, string>> = {
  'principles of american democracy': PRINCIPLES_ID_2020,
};

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function bankIdToAppId(bankId: string, version: TestVersion): string {
  if (version === '2008') {
    if (bankId === 'the-1800s') return '1800s';
    if (bankId === 'recent-american-history') return 'recent-history';
  }
  return bankId;
}

export function normalizeFocusCategoryId(value: string | null | undefined, version: TestVersion): string | null {
  if (!value) return null;
  const token = normalize(value);
  const appIds = FOCUS_CATEGORY_IDS[version] as readonly string[];

  if (version === '2020' && token === normalize('Geography')) return null;
  if (appIds.includes(token)) return token;

  const legacyTitle = LEGACY_TITLE_ALIASES[token];
  if (legacyTitle && appIds.includes(legacyTitle)) return legacyTitle;
  if (version === '2020' && token === LEGACY_PRINCIPLES_ID) return PRINCIPLES_ID_2020;
  if (version === '2008' && token === PRINCIPLES_ID_2020) return LEGACY_PRINCIPLES_ID;

  const aliased = CATEGORY_ID_ALIASES[token];
  if (aliased && appIds.includes(aliased)) return aliased;

  for (const category of getBank(version).categories) {
    if (normalize(category.title) === token) return bankIdToAppId(category.id, version);
  }
  return null;
}

export function expandFocusCategoryIds(value: string, version: TestVersion): string[] {
  const token = normalize(value);
  if (version === '2020' && token === normalize('Geography')) {
    return ['symbols', 'recent-history'];
  }
  const id = normalizeFocusCategoryId(value, version);
  return id ? [id] : [];
}

export function filterItemsByFocus(
  items: readonly BankItem[],
  categoryIds: readonly string[],
  version: TestVersion,
): BankItem[] {
  if (categoryIds.length === 0) return items.slice();
  const wanted = new Set<string>();
  for (const id of categoryIds) {
    for (const expanded of expandFocusCategoryIds(id, version)) wanted.add(expanded);
  }
  if (wanted.size === 0) return items.slice();
  return items.filter((item) => {
    const id = normalizeFocusCategoryId(item.studyCategoryId, version);
    return id !== null && wanted.has(id);
  });
}

/** The focus pool, or the whole pool when the filter matches nothing. */
export function focusedItems(
  items: readonly BankItem[],
  categoryIds: readonly string[],
  version: TestVersion,
): BankItem[] {
  const pool = filterItemsByFocus(items, categoryIds, version);
  return pool.length > 0 ? pool : items.slice();
}

export interface FocusCycleState {
  remaining: Set<string>;
  cycleRestarted: boolean;
}

export function focusCycleState(poolIds: readonly string[], orderedAskedIds: readonly string[]): FocusCycleState {
  if (poolIds.length === 0) return { remaining: new Set(), cycleRestarted: false };
  const pool = new Set(poolIds);
  let asked = new Set<string>();
  let restarted = false;
  for (const id of orderedAskedIds) {
    if (!pool.has(id)) continue;
    if (asked.size === 0 && restarted) restarted = false;
    asked.add(id);
    if (asked.size === pool.size) {
      asked = new Set();
      restarted = true;
    }
  }
  return { remaining: asked, cycleRestarted: restarted };
}
