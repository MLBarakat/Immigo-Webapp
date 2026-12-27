import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Phase 1 design token ratchet (plan §5.3).
 *
 * Scans production source under src/ (excluding __tests__, *.test.* and the
 * dev-only UI gallery in src/gallery, which is not in the production build)
 * and compares rule counts with tests/governance/ui-token-baseline.json. A
 * count may not rise. Lower the baseline when a component is migrated; a raise
 * needs an owner-approved C3 note recorded in the baseline file.
 */

interface Baseline {
  approvedRaiseC3Note?: string;
  rawColor: { total: number; files: Record<string, number> };
  rawZ: number;
  palette: number;
  dark: number;
  arb: number;
  inline: number;
}

const root = resolve(__dirname, '../..');
const baseline = JSON.parse(
  readFileSync(resolve(root, 'tests/governance/ui-token-baseline.json'), 'utf8'),
) as Baseline;

const RULES: Record<Exclude<keyof Baseline, 'approvedRaiseC3Note' | 'rawColor'>, RegExp> = {
  rawZ: /\bz-(?:\[[^\]]+\]|\d+)\b/g,
  palette: /\b(?:bg|text|border|ring|from|to|via|fill|stroke|outline|divide|placeholder|accent)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/g,
  dark: /dark:/g,
  arb: /\b(?:w|h|min-w|min-h|max-w|max-h|top|bottom|left|right|inset|start|end|gap|pt|pb|pl|pr|px|py|mt|mb|ml|mr|mx|my)-\[[^\]]+\]/g,
  inline: /style=\{\{[^}]*?\b(?:color|background|backgroundColor|zIndex)\s*:/g,
};

const RAW_COLOR = /#[0-9a-fA-F]{3,8}\b|\brgba?\((?!\s*var\()|\bhsla?\((?!\s*var\()/g;

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const absolute = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__' || entry.name === 'node_modules') continue;
      // Dev-only gallery chrome is not shipped (plan §9.1); its real components
      // under src/components are already scanned.
      if (relative(root, absolute).split(sep).join('/') === 'src/gallery') continue;
      walk(absolute, out);
    } else if (entry.isFile() && /\.(tsx?|jsx?)$/.test(entry.name) && !entry.name.includes('.test.')) {
      out.push(relative(root, absolute).split(sep).join('/'));
    }
  }
  return out;
}

function countMatches(content: string, pattern: RegExp): number {
  return (content.match(pattern) ?? []).length;
}

const files = walk(resolve(root, 'src'));
const contents = new Map<string, string>();
for (const file of files) {
  contents.set(file, readFileSync(resolve(root, file), 'utf8'));
}

function ruleTotal(pattern: RegExp): number {
  let total = 0;
  for (const content of contents.values()) total += countMatches(content, pattern);
  return total;
}

describe('Phase 1 UI token ratchet', () => {
  it('does not add raw color literals in new files and does not exceed the raw color baseline', () => {
    const found: Record<string, number> = {};
    for (const [file, content] of contents) {
      const count = countMatches(content, RAW_COLOR);
      if (count > 0) found[file] = count;
    }
    const violations: string[] = [];
    for (const [file, count] of Object.entries(found)) {
      const allowed = baseline.rawColor.files[file];
      if (allowed === undefined) {
        violations.push(`${file}: ${count} raw color literal(s) not in the allowlist`);
      } else if (count > allowed) {
        violations.push(`${file}: ${count} raw color literal(s) exceeds baseline ${allowed}`);
      }
    }
    expect(violations).toEqual([]);
    const foundTotal = Object.values(found).reduce((sum, count) => sum + count, 0);
    expect(foundTotal).toBeLessThanOrEqual(baseline.rawColor.total);
  });

  for (const [rule, pattern] of Object.entries(RULES)) {
    it(`${rule} count does not exceed the baseline (${baseline[rule as keyof typeof RULES]})`, () => {
      const total = ruleTotal(pattern);
      const limit = baseline[rule as keyof typeof RULES] as number;
      expect(total, `${rule}: ${total} exceeds baseline ${limit}. Migrate a component or record an approved C3 note.`).toBeLessThanOrEqual(limit);
    });
  }

  it('baseline has no recorded baseline raise without an approved C3 note', () => {
    if (baseline.approvedRaiseC3Note !== undefined) {
      expect(baseline.approvedRaiseC3Note.trim().length).toBeGreaterThan(10);
    }
  });
});
