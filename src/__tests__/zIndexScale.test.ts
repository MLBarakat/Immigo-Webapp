import { readdirSync, readFileSync } from 'fs';
import { join, relative, resolve, sep } from 'path';
import { describe, expect, it } from 'vitest';

/**
 * T-1.14: one z-index scale (§3.2), enforced by a source scan.
 * New raw `z-[n]` / `z-0…z-50` utilities fail this test. Component-internal stacking
 * (inside a single component, e.g. onboarding layers or a floating jump button) is
 * allowlisted by file with the exact classes allowed.
 */

const EXPECTED_SCALE = {
  panelHeader: '10',
  island: '30',
  card: '40',
  popover: '55',
  modal: '60',
  toast: '70',
  critical: '80',
};

/** Raw utilities that remain on purpose, by file. Each is local stacking inside one component. */
const INTERNAL_ALLOWLIST: Record<string, string[]> = {
  'src/components/onboarding/OnboardingShell.tsx': ['z-0', 'z-[1]', 'z-[2]'],
  'src/components/onboarding/WelcomeStep.tsx': ['z-[2]'],
  'src/components/VoiceHub.tsx': ['z-20'],
  'src/components/ConversationHistory.tsx': ['z-20'],
};

const RAW_Z = /(?<![\w-])z-(?:\[\d+\]|\d+)(?![\w-])/g;

function collectTsx(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__' || entry.name === 'node_modules') continue;
      collectTsx(full, out);
    } else if (entry.name.endsWith('.tsx') && !entry.name.endsWith('.test.tsx')) {
      out.push(full);
    }
  }
  return out;
}

function rawZUtilities(): Map<string, string[]> {
  const root = resolve(process.cwd(), 'src');
  const found = new Map<string, string[]>();
  for (const file of collectTsx(root)) {
    const source = readFileSync(file, 'utf8');
    const matches = source.match(RAW_Z);
    if (matches) {
      const rel = relative(process.cwd(), file).split(sep).join('/');
      found.set(rel, [...new Set(matches)].sort());
    }
  }
  return found;
}

describe('z-index scale (T-1.14)', () => {
  it('defines the §3.2 tokens, including critical above toast', () => {
    const source = readFileSync(resolve(process.cwd(), 'tailwind.config.js'), 'utf8');
    const block = source.match(/zIndex:\s*\{([^}]*)\}/);
    expect(block).not.toBeNull();
    const tokens: Record<string, string> = {};
    for (const pair of block![1].matchAll(/(\w+):\s*'(\d+)'/g)) tokens[pair[1]] = pair[2];
    expect(tokens).toEqual(EXPECTED_SCALE);
  });

  it('has no raw z-50 or z-[n] overlay left outside the internal allowlist', () => {
    const found = rawZUtilities();
    const violations: string[] = [];
    for (const [file, classes] of found) {
      const allowed = new Set(INTERNAL_ALLOWLIST[file] ?? []);
      for (const cls of classes) {
        if (!allowed.has(cls)) violations.push(`${file}: ${cls}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('keeps the internal allowlist exact: no entry is stale, and allowed files use only the listed classes', () => {
    const found = rawZUtilities();
    for (const [file, allowed] of Object.entries(INTERNAL_ALLOWLIST)) {
      expect(found.get(file) ?? []).toEqual([...allowed].sort());
    }
  });

  it('never uses z-50 anywhere in source (overlays use z-modal)', () => {
    const found = rawZUtilities();
    for (const classes of found.values()) {
      expect(classes).not.toContain('z-50');
    }
  });
});
