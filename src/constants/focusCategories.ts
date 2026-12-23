export type FocusTestVersion = '2008' | '2020';

export interface FocusCategory {
  id: string;
  label: string;
}

type CategoryTitles = Partial<Record<FocusTestVersion, string>>;

/**
 * Official USCIS study categories. The two bank editions have different
 * official lists: the 2008 bank has nine categories (including Geography);
 * the 128-question bank has the eight categories of USCIS M-1778 (09/25).
 */
const CATEGORY_TITLES: Record<string, CategoryTitles> = {
  'principles-of-american-government': {
    '2020': 'Principles of American Government',
  },
  'principles-of-american-democracy': {
    '2008': 'Principles of American Democracy',
  },
  'system-of-government': {
    '2008': 'System of Government',
    '2020': 'System of Government',
  },
  'rights-and-responsibilities': {
    '2008': 'Rights and Responsibilities',
    '2020': 'Rights and Responsibilities',
  },
  'colonial-period-and-independence': {
    '2008': 'Colonial Period and Independence',
    '2020': 'Colonial Period and Independence',
  },
  '1800s': {
    '2008': 'The 1800s',
    '2020': '1800s',
  },
  'recent-history': {
    '2008': 'Recent American History',
    '2020': 'Recent American History and Other Important Historical Information',
  },
  geography: {
    '2008': 'Geography',
  },
  symbols: {
    '2008': 'Symbols',
    '2020': 'Symbols',
  },
  holidays: {
    '2008': 'Holidays',
    '2020': 'Holidays',
  },
};

/** Official focus IDs, in bank order, for each test version. */
export const FOCUS_CATEGORY_IDS: Record<FocusTestVersion, readonly string[]> = {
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

/**
 * Stored verbatim in `user_settings.learning_goal` when the learner chooses
 * every category. It is deliberately human-readable because the column is a
 * plain text note and older clients may display it as-is.
 */
export const ALL_FOCUS_AREAS = 'All focus areas';
export const MAX_FOCUS_CATEGORIES = 3;

export function isAllFocusAreas(value: string | null | undefined): boolean {
  return normalize(value ?? '') === normalize(ALL_FOCUS_AREAS);
}

/** Display name for a category id in either edition; an unknown id is returned as is. */
export function getFocusCategoryLabel(id: string): string {
  const titles = CATEGORY_TITLES[id];
  return titles?.['2020'] ?? titles?.['2008'] ?? id;
}

export function getFocusCategories(version: FocusTestVersion): FocusCategory[] {
  return FOCUS_CATEGORY_IDS[version].map(id => ({
    id,
    label: CATEGORY_TITLES[id][version]!,
  }));
}

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

/** Maps a category name across editions and renames (D-15). */
function canonicalIdForVersion(id: string, version: FocusTestVersion): string {
  if (version === '2020' && id === 'principles-of-american-democracy') {
    return 'principles-of-american-government';
  }
  if (version === '2008' && id === 'principles-of-american-government') {
    return 'principles-of-american-democracy';
  }
  return id;
}

function findCategoryIds(chunk: string, version: FocusTestVersion): string[] {
  const normalized = normalize(chunk);
  if (version === '2020' && normalized === normalize('Geography')) {
    return ['symbols', 'recent-history'];
  }
  for (const [id, titles] of Object.entries(CATEGORY_TITLES)) {
    const matches = normalize(id) === normalized
      || (titles['2008'] !== undefined && normalize(titles['2008']) === normalized)
      || (titles['2020'] !== undefined && normalize(titles['2020']) === normalized);
    if (!matches) continue;
    const canonical = canonicalIdForVersion(id, version);
    if (FOCUS_CATEGORY_IDS[version].includes(canonical)) return [canonical];
  }
  return [];
}

export interface ParsedLearningGoal {
  selectedIds: string[];
  other: string;
  allFocusAreas: boolean;
}

/**
 * Reads a saved goal (categories joined with "; ") into checkbox ids and the
 * free-text Other value. Unrecognized chunks are preserved as Other text so a
 * hand-written goal is never lost.
 */
export function parseLearningGoal(
  value: string | null | undefined,
  version: FocusTestVersion,
): ParsedLearningGoal {
  if (isAllFocusAreas(value)) return { selectedIds: [], other: '', allFocusAreas: true };
  const chunks = (value ?? '')
    .split(';')
    .map(chunk => chunk.trim())
    .filter(Boolean);
  const selectedIds: string[] = [];
  const other: string[] = [];
  for (const chunk of chunks) {
    const ids = findCategoryIds(chunk, version);
    if (ids.length > 0) {
      for (const id of ids) {
        if (!selectedIds.includes(id)) selectedIds.push(id);
      }
    } else {
      other.push(chunk);
    }
  }
  // An empty goal means the learner has not narrowed anything yet, so the
  // selector opens on the same "All focus areas" option that gets stored.
  return {
    selectedIds: selectedIds.slice(0, MAX_FOCUS_CATEGORIES),
    other: other.join('; '),
    allFocusAreas: chunks.length === 0,
  };
}

/** Saves selected categories using the active bank edition's labels. */
export function serializeLearningGoal(
  selectedIds: string[],
  other: string,
  version: FocusTestVersion,
  allFocusAreas = false,
): string {
  if (allFocusAreas) return ALL_FOCUS_AREAS;
  const parts = selectedIds
    .map(id => CATEGORY_TITLES[id]?.[version])
    .filter((label): label is string => Boolean(label));
  const cleanOther = other.trim();
  if (cleanOther) parts.push(cleanOther);
  return parts.join('; ');
}
