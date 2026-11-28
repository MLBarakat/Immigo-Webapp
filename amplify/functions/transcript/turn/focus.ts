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
import { chooseDiverseCandidate, PRACTICE_DIVERSITY_WINDOW, STRICT_DIVERSITY, type DiversityScope } from './topic-diversity';
import { shuffleWithSeed } from './seeded-random';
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

export interface FocusCycleState {
  /** Items already asked in the current pass. */
  remaining: Set<string>;
  /** The previous turn completed a full pass, so this pick starts a new one. */
  cycleRestarted: boolean;
}

/**
 * Reconstructs the current pass from the session's ordered graded items.
 * A pass ends the moment every pool item has been seen once; the simulation
 * then clears the set, which is why the tail after the last full pass is the
 * only reliable "asked this time around" list without adding DB state.
 */
export function focusCycleState(
  poolIds: string[],
  orderedAskedIds: string[],
): FocusCycleState {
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

export interface FocusedQuestionSelection {
  item: CivicsItem;
  cycleRestarted: boolean;
}

/**
 * Practice picks a random item from the current focus pass. A full pass is
 * required before any item can repeat, and the caller gets the notice flag on
 * the pick that starts the next pass.
 *
 * When `options.seed` is provided (a session id), selection is seeded and
 * reproducible: the same session always yields the same sequence, while
 * different sessions yield different sequences. The seed also drives topic
 * diversity, so a session never drills one category by accident.
 */
export function selectFocusedPracticeQuestion(
  version: TestVersion,
  categoryIds: string[],
  orderedAskedIds: string[],
  currentItemId: string | null = null,
  options: { seed?: string } = {},
): FocusedQuestionSelection {
  const pool = focusedItems(version, categoryIds);
  const state = focusCycleState(pool.map(item => item.id), orderedAskedIds);
  let candidates = pool.filter(item => !state.remaining.has(item.id) && item.id !== currentItemId);
  if (candidates.length === 0) {
    candidates = pool.filter(item => !state.remaining.has(item.id));
  }
  if (candidates.length === 0) {
    // Only possible for a one-question focus: a "pass" cannot avoid repeating
    // the same item, so surface the cycle notice instead of getting stuck.
    const fallback = pool.filter(item => item.id !== currentItemId);
    const items = fallback.length > 0 ? fallback : pool;
    return {
      item: options.seed
        ? shuffleWithSeed(items, options.seed)[0]
        : items[Math.floor(Math.random() * items.length)],
      cycleRestarted: true,
    };
  }

  // Topic diversity for Practice: apply the same category/cluster constraints
  // over a rolling test-sized block so a session never drills one topic.
  // The history window is one item smaller than the block size so that adding
  // the current pick yields a full block; this matches the test's sliding
  // window which includes the current question.
  const window = orderedAskedIds.slice(-(PRACTICE_DIVERSITY_WINDOW[version] - 1));
  const historyItems = window.map(id => pool.find(item => item.id === id)!).filter(Boolean);
  const scope: DiversityScope = {
    version,
    history: historyItems,
    scopeSize: PRACTICE_DIVERSITY_WINDOW[version],
    activeConstraints: STRICT_DIVERSITY,
  };
  const ordered = options.seed ? shuffleWithSeed(candidates, options.seed) : candidates;
  const choice = chooseDiverseCandidate(ordered, scope);
  const picked = choice ? choice.item : ordered[0];

  return {
    item: picked,
    cycleRestarted: state.cycleRestarted,
  };
}

/**
 * Study walks the focus pool in bank order. The learner's ordered mode-scoped
 * history is the pass state, so closing the app does not restart coverage:
 * the next pick continues at the first question they have not studied yet.
 * The notice appears on the first pick after every pool item has been seen.
 */
export function selectFocusedStudyQuestion(
  version: TestVersion,
  categoryIds: string[],
  orderedAskedIds: string[] = [],
  currentItemId: string | null = null,
): FocusedQuestionSelection {
  const pool = focusedItems(version, categoryIds)
    .slice()
    .sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
  if (pool.length === 0) {
    const fallback = allItems(version);
    return { item: fallback[0], cycleRestarted: false };
  }
  const state = focusCycleState(pool.map(item => item.id), orderedAskedIds);
  const next = pool.find(item => !state.remaining.has(item.id) && item.id !== currentItemId)
    ?? pool.find(item => !state.remaining.has(item.id))
    ?? pool[0];
  return {
    item: next,
    cycleRestarted: state.cycleRestarted && state.remaining.size === 0,
  };
}
