// F-17 PLAN-REC-01 PR-06: validated, versioned access to the bundled bank.
// The JSON is static build input, but it is still narrowed at this boundary so
// the engine never trusts an unvalidated shape.

import bank2008Json from '../../transcript/civics-bank.2008-100.json';
import bank2020Json from '../../transcript/civics-bank.2020-128.json';
import type { BankCategory, BankDefinition, BankItem, TestVersion } from './types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`Bank ${field} must be a non-empty string.`);
  }
  return value;
}

function requireNumber(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`Bank ${field} must be a finite number.`);
  }
  return value;
}

function optionalBoolean(value: unknown, field: string): boolean {
  if (value === undefined) return false;
  if (typeof value !== 'boolean') {
    throw new Error(`Bank ${field} must be a boolean when present.`);
  }
  return value;
}

function optionalString(value: unknown, field: string): string | null {
  if (value === undefined || value === null) return null;
  return requireString(value, field);
}

function parseItem(value: unknown, version: TestVersion): BankItem {
  if (!isRecord(value)) {
    throw new Error('Bank item must be an object.');
  }
  const kind = value.kind;
  if (kind !== 'static' && kind !== 'dynamic') {
    throw new Error('Bank item kind must be static or dynamic.');
  }
  if (!Array.isArray(value.acceptableAnswers) || !value.acceptableAnswers.every((entry) => typeof entry === 'string')) {
    throw new Error('Bank item acceptableAnswers must be a string array.');
  }
  return {
    id: requireString(value.id, 'item.id'),
    number: requireNumber(value.number, 'item.number'),
    version,
    asterisk: optionalBoolean(value.asterisk, 'item.asterisk'),
    jurisdictionDependent: optionalBoolean(value.jurisdictionDependent, 'item.jurisdictionDependent'),
    studyCategoryId: optionalString(value.studyCategoryId, 'item.studyCategoryId'),
    topicCluster: optionalString(value.topicCluster, 'item.topicCluster'),
  };
}

function parseCategory(value: unknown): BankCategory {
  if (!isRecord(value)) {
    throw new Error('Bank category must be an object.');
  }
  return {
    id: requireString(value.id, 'category.id'),
    title: requireString(value.title, 'category.title'),
    firstQuestion: requireNumber(value.firstQuestion, 'category.firstQuestion'),
    lastQuestion: requireNumber(value.lastQuestion, 'category.lastQuestion'),
  };
}

function parseBank(value: unknown, version: TestVersion): BankDefinition {
  if (!isRecord(value) || !Array.isArray(value.items) || !isRecord(value.studyKnowledge)
    || !Array.isArray(value.studyKnowledge.categories)) {
    throw new Error(`Bank ${version} has an invalid shape.`);
  }
  return {
    version,
    edition: requireString(value.edition, 'edition'),
    items: value.items.map((item) => parseItem(item, version)),
    categories: value.studyKnowledge.categories.map(parseCategory),
  };
}

const banks: Record<TestVersion, BankDefinition> = {
  '2008': parseBank(bank2008Json, '2008'),
  '2020': parseBank(bank2020Json, '2020'),
};

export function getBank(version: TestVersion): BankDefinition {
  return banks[version];
}

function normalizeToken(value: string): string {
  return value.trim().toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

const CATEGORY_ALIASES: Record<string, string> = {
  'the-1800s': '1800s',
  'recent-american-history': 'recent-history',
  'principles-of-american-democracy': 'principles-of-american-government',
  'principles-of-american-government': 'principles-of-american-democracy',
};

interface CategoryIndex {
  ids: Set<string>;
  titleTokens: string[];
}

const CATEGORY_INDEXES = new Map<TestVersion, CategoryIndex>();

function categoryIndex(version: TestVersion): CategoryIndex {
  const cached = CATEGORY_INDEXES.get(version);
  if (cached) return cached;
  const categories = getBank(version).categories;
  const index: CategoryIndex = {
    ids: new Set(categories.map((category) => normalizeToken(category.id))),
    titleTokens: categories.map((category) => normalizeToken(category.title)),
  };
  CATEGORY_INDEXES.set(version, index);
  return index;
}

function resolveAliases(token: string, version: TestVersion): string[] {
  const index = categoryIndex(version);
  const candidates = [token];
  const alias = CATEGORY_ALIASES[token];
  if (alias) candidates.push(alias);
  candidates.push(...index.titleTokens);
  const resolved = candidates
    .map((candidate) => (CATEGORY_ALIASES[candidate] ?? candidate))
    .find((candidate) => index.ids.has(candidate));
  return resolved ? [resolved] : [];
}

/** Resolves a stored id or official category title to one production bank id. */
export function normalizeCategoryId(value: string | null | undefined, version: TestVersion): string | null {
  if (!value) return null;
  const token = normalizeToken(value);
  if (!token) return null;
  if (version === '2020' && token === 'geography') return null;
  return resolveAliases(token, version)[0] ?? null;
}

/** Expands legacy multi-successor labels such as Geography in the 2020 bank. */
export function expandCategoryIds(value: string | null | undefined, version: TestVersion): string[] {
  if (!value) return [];
  const token = normalizeToken(value);
  if (version === '2020' && token === 'geography') {
    return ['symbols', 'recent-history'];
  }
  const resolved = normalizeCategoryId(value, version);
  return resolved === null ? [] : [resolved];
}
