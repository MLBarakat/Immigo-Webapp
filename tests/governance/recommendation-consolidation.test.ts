import { readdirSync, readFileSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';

import { describe, expect, it } from 'vitest';

interface SourceFile {
  path: string;
  content: string;
}

interface Rule {
  id: string;
  reason: string;
  pattern: RegExp;
  /** Temporary, file-scoped exceptions that PR-R2 removes. */
  allow: readonly string[];
}

const ROOTS = ['src', resolve('amplify', 'functions')] as const;
const ENGINE_PREFIX = ['amplify', 'functions', 'shared', 'recommendation'].join(sep);

const RULES: readonly Rule[] = [
  {
    id: 'recommendLearningMode',
    reason: 'mode choice belongs to the server engine, not a shared 60% rule',
    pattern: /recommendLearningMode/,
    allow: [],
  },
  {
    id: 'recommendedPathRef',
    reason: 'client-held recommendation state is replaced by server-rendered plan actions',
    pattern: /recommendedPathRef/,
    allow: ['src/hooks/useConversation.ts'],
  },
  {
    id: 'setRecommendedPath',
    reason: 'client-held recommendation state is replaced by server-rendered plan actions',
    pattern: /setRecommendedPath/,
    allow: ['src/App.tsx', 'src/hooks/useConversation.ts'],
  },
  {
    id: 'question_mastery',
    reason: 'legacy mastery view is replaced by plan item status and drops in PR-R2',
    pattern: /question_mastery/,
    allow: ['src/components/RightPanel.tsx', 'src/services/liveProgressService.ts'],
  },
  {
    id: 'MASTERY_MIN_ATTEMPTS',
    reason: 'mastery thresholds belong to the engine item model',
    pattern: /MASTERY_MIN_ATTEMPTS/,
    allow: [],
  },
  {
    id: 'selectNextQuestion',
    reason: 'item selection belongs to the engine schedulers',
    pattern: /selectNextQuestion/,
    allow: [],
  },
  {
    id: 'inline mastery attempts',
    reason: 'inline attempts-and-accuracy mastery rules belong to the engine item model',
    pattern: /attempts\s*>=\s*3\s*&&/,
    allow: [],
  },
  {
    id: 'inline mastery accuracy',
    reason: 'inline attempts-and-accuracy mastery rules belong to the engine item model',
    pattern: />\s*0\.85/,
    allow: [],
  },
  {
    id: 'model-suggested recommendation',
    reason: 'the model must not suggest a focus, goal, mode or next step',
    pattern: /suggest(?:\s+\d+\s*-\s*\d+)?(?:\s+one)?(?:\s+specific)?(?:\s+small)?\s+(?:a\s+)?(?:focus|goal|mode|next step)/i,
    allow: [],
  },
];

function collectSourceFiles(directory: string, files: SourceFile[] = []): SourceFile[] {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const fullPath = resolve(directory, entry.name);
    const repoPath = relative(process.cwd(), fullPath).split(sep).join('/');

    if (entry.isDirectory()) {
      if (entry.name === '__tests__' || entry.name === 'tests') continue;
      if (repoPath.startsWith(ENGINE_PREFIX.split(sep).join('/'))) continue;
      collectSourceFiles(fullPath, files);
      continue;
    }

    if (!/\.(ts|tsx)$/.test(entry.name) || /\.(test|spec)\.(ts|tsx)$/.test(entry.name)) continue;
    if (repoPath.startsWith(ENGINE_PREFIX.split(sep).join('/'))) continue;
    files.push({ path: repoPath, content: readFileSync(fullPath, 'utf8') });
  }
  return files;
}

describe('F-17 recommendation consolidation guard', () => {
  const files = ROOTS.flatMap((root) => collectSourceFiles(resolve(root)));

  it.each(RULES)('$id: $reason', (rule) => {
    const hits = files
      .filter((file) => !rule.allow.includes(file.path))
      .filter((file) => rule.pattern.test(file.content))
      .map((file) => file.path);

    expect(hits).toEqual([]);
  });
});
