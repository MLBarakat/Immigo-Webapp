// amplify/functions/transcript/turn/focus.ts
// Practice/Study focus areas.
//
// The database stores a learning goal as human-readable text (category labels
// joined with "; ", or the exact "All focus areas" sentinel). The selector
// needs stable, version-specific app focus IDs, so this module owns the
// translation both ways.
//
// Each bank edition has its own official category list:
//   - 2008: nine categories (Geography exists; bank slugs "the-1800s" and
//     "recent-american-history" differ from the app IDs "1800s" and
//     "recent-history").
//   - 2020 (128-question list): the eight categories of USCIS M-1778 (09/25),
//     with no Geography.

import { allItems, getStudyCategories } from './bank';
import type { CivicsItem, TestVersion } from './types';

export const ALL_FOCUS_AREAS = 'All focus areas';

const LEGACY_PRINCIPLES_ID = 'principles-of-american-democracy';
const PRINCIPLES_ID_2020 = 'principles-of-american-government';

/** App focus IDs, in official bank order, for each bank edition. */
export const FOCUS_CATEGORY_IDS: Record<TestVersion, readonly string[]> = {
  '2008': [
    'principles-of-american-democracy',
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
    'principles-of-american-government',
    'system-of-government',
    'rights-and-responsibilities',
    'colonial-period-and-independence',
    '1800s',
    'recent-history',
    'symbols',
    'holidays',
  ],
};

/** Bank slugs that differ from the app's focus ids (2008 bank only). */
const CATEGORY_ID_ALIASES: Record<string, string> = {
  'the-1800s': '1800s',
  'recent-american-history': 'recent-history',
};

/** Legacy category titles that must still resolve (stored goals, UI copy). */
const LEGACY_TITLE_ALIASES: Record<string, string> = {
  'principles of american democracy': 'principles-of-american-government',
};

/**
 * Maps a bank category id to the app focus id for one edition. The 2008 bank
 * uses slugs that differ from the app ids; the 2020 bank ids match 1:1.
 */
function bankIdToAppId(bankId: string, version: TestVersion): string {
  if (version === '2008') {
    if (bankId === 'the-1800s') return '1800s';
    if (bankId === 'recent-american-history') return 'recent-history';
  }
  return bankId;
}

export interface ParsedFocusGoal {
  all: boolean;
  categoryIds: string[];
  labels: string[];
}

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * Resolves a stored id, bank slug, or category title to an app focus id for
 * one bank edition. Returns null when the value has no single successor
 * (for example "Geography" in the 2020 edition maps to two categories; use
 * `expandFocusCategoryIds`).
 */
export function normalizeFocusCategoryId(
  value: string | null | undefined,
  version?: TestVersion,
): string | null {
  if (!value) return null;
  const token = normalize(value);

  if (version) {
    // Geography was removed from the 2020 list; it has no single successor.
    if (version === '2020' && token === normalize('Geography')) return null;

    // Direct app focus id.
    if ((FOCUS_CATEGORY_IDS[version] as readonly string[]).includes(token)) return token;

    // Legacy principles rename: old id/title resolves to the new 2020 id.
    const legacy = LEGACY_TITLE_ALIASES[token];
    if (legacy && (FOCUS_CATEGORY_IDS[version] as readonly string[]).includes(legacy)) {
      return legacy;
    }
    if (version === '2020' && token === LEGACY_PRINCIPLES_ID) return PRINCIPLES_ID_2020;
    if (version === '2008' && token === PRINCIPLES_ID_2020) return LEGACY_PRINCIPLES_ID;

    // Bank slug aliases.
    const aliased = CATEGORY_ID_ALIASES[token];
    if (aliased && (FOCUS_CATEGORY_IDS[version] as readonly string[]).includes(aliased)) {
      return aliased;
    }

    // Match by bank category title.
    for (const category of getStudyCategories(version)) {
      if (normalize(category.title) === token) {
        return bankIdToAppId(category.id, version);
      }
    }
    return null;
  }

  // Version-less resolution (used by legacy callers): match any app id or
  // alias across both editions.
  const alias = CATEGORY_ID_ALIASES[token];
  if (alias) return alias;
  for (const edition of ['2008', '2020'] as const) {
    if ((FOCUS_CATEGORY_IDS[edition] as readonly string[]).includes(token)) return token;
    for (const category of getStudyCategories(edition)) {
      if (normalize(category.id) === token || normalize(category.title) === token) {
        return bankIdToAppId(category.id, edition);
      }
    }
  }
  return null;
}

/**
 * Expands one stored/selected value into the app focus ids it covers for a
 * bank edition. Stored "Geography" in the 2020 edition maps to both Symbols
 * and Recent American History (the official homes of Q117–120).
 */
export function expandFocusCategoryIds(value: string, version: TestVersion): string[] {
  const token = normalize(value);
  if (version === '2020' && token === normalize('Geography')) {
    return ['symbols', 'recent-history'];
  }
  const id = normalizeFocusCategoryId(value, version);
  return id ? [id] : [];
}

export function isAllFocusAreas(value: string | null | undefined): boolean {
  return normalize(value ?? '') === normalize(ALL_FOCUS_AREAS);
}

/** Reads a saved goal into selector IDs. Unknown free text means "no filter". */
export function parseFocusGoal(
  value: string | null | undefined,
  version: TestVersion,
): ParsedFocusGoal {
  const trimmed = (value ?? '').trim();
  if (!trimmed || isAllFocusAreas(trimmed)) {
    return { all: true, categoryIds: [], labels: [] };
  }
  const categoryIds: string[] = [];
  for (const chunk of trimmed.split(';').map(part => part.trim()).filter(Boolean)) {
    for (const id of expandFocusCategoryIds(chunk, version)) {
      if (!categoryIds.includes(id)) categoryIds.push(id);
    }
  }
  if (categoryIds.length === 0) {
    // A hand-written "Other" goal has no category to filter on; selection
    // falls back to the whole bank rather than silently asking nothing.
    return { all: true, categoryIds: [], labels: [] };
  }
  const limited = categoryIds.slice(0, 3);
  return {
    all: false,
    categoryIds: limited,
    labels: limited.map(id => focusCategoryLabel(id, version) ?? id),
  };
}

/** Saves selected categories using the active bank edition's labels. */
export function serializeFocusGoal(
  categoryIds: string[],
  all: boolean,
  version: TestVersion,
): string {
  if (all) return ALL_FOCUS_AREAS;
  const labels = categoryIds
    .map(id => focusCategoryLabel(id, version))
    .filter((label): label is string => Boolean(label));
  return labels.length > 0 ? labels.join('; ') : ALL_FOCUS_AREAS;
}

export function focusCategoryLabel(id: string, version: TestVersion): string | null {
  const target = normalizeFocusCategoryId(id, version);
  if (!target) return null;
  const category = getStudyCategories(version).find(
    entry => bankIdToAppId(entry.id, version) === target,
  );
  return category?.title ?? null;
}

export function filterItemsByFocus(
  items: CivicsItem[],
  categoryIds: string[],
): CivicsItem[] {
  if (categoryIds.length === 0) return items;
  const version: TestVersion = items[0]?.edition === '2008-100' ? '2008' : '2020';
  const wanted = new Set<string>();
  for (const id of categoryIds) {
    for (const expanded of expandFocusCategoryIds(id, version)) wanted.add(expanded);
  }
  if (wanted.size === 0) return items;
  return items.filter((item) => {
    const itemVersion: TestVersion = item.edition === '2008-100' ? '2008' : '2020';
    const id = normalizeFocusCategoryId(item.studyCategoryId, itemVersion);
    return id !== null && wanted.has(id);
  });
}

/** The focus pool, or the whole bank when the filter matches nothing. */
export function focusedItems(version: TestVersion, categoryIds: string[]): CivicsItem[] {
  const pool = filterItemsByFocus(allItems(version), categoryIds);
  return pool.length > 0 ? pool : allItems(version);
}
