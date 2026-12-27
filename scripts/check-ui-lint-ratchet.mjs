#!/usr/bin/env node
/**
 * Phase 6 lint ratchet (plan §18.3 N-09).
 *
 * eslint.config.js enables the jsx-a11y recommended rules that pass today.
 * The seven rules with existing violations stay off there and are counted
 * here against tests/governance/ui-lint-baseline.json, together with the
 * banned-pattern counts (<button> without an explicit type, window.confirm,
 * window.alert, physical direction classes). A count may not rise. Lower the
 * baseline when a component is fixed; a raise needs an owner-approved C3 note.
 */
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const baseline = JSON.parse(
  readFileSync(resolve(root, 'tests/governance/ui-lint-baseline.json'), 'utf8'),
);

const BUTTON = /<button\b([^>]*)>/gs;
const BUTTON_TYPE = /\btype\s*=/;
const WINDOW_CONFIRM = /\bwindow\.confirm\s*\(/g;
const WINDOW_ALERT = /\bwindow\.alert\s*\(/g;
const PHYSICAL_DIRECTION = /\b(?:ml|mr|pl|pr|text-left|text-right|border-l|border-r)-[\w[]/g;

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const absolute = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__' || entry.name === 'node_modules') continue;
      // Dev-only gallery chrome is not shipped (plan §9.1).
      if (relative(root, absolute).split(sep).join('/') === 'src/gallery') continue;
      walk(absolute, out);
    } else if (entry.isFile() && /\.(tsx?|jsx?)$/.test(entry.name) && !entry.name.includes('.test.')) {
      out.push(relative(root, absolute).split(sep).join('/'));
    }
  }
  return out;
}

function countMatches(content, pattern) {
  return (content.match(pattern) ?? []).length;
}

const files = walk(resolve(root, 'src'));
const contents = new Map();
for (const file of files) contents.set(file, readFileSync(resolve(root, file), 'utf8'));

function patternTotal(pattern) {
  let total = 0;
  for (const content of contents.values()) total += countMatches(content, pattern);
  return total;
}

function buttonWithoutTypeTotal() {
  let total = 0;
  for (const content of contents.values()) {
    for (const match of content.matchAll(BUTTON)) {
      if (!BUTTON_TYPE.test(match[1] ?? '')) total += 1;
    }
  }
  return total;
}

function jsxA11yCounts() {
  const eslintBin = resolve(root, 'node_modules/eslint/bin/eslint.js');
  const run = spawnSync(
    process.execPath,
    [eslintBin, '-c', 'eslint.a11y.config.js', 'src', '-f', 'json'],
    { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  let results;
  try {
    results = JSON.parse(run.stdout);
  } catch {
    console.error(`eslint ratchet config did not return JSON: ${run.stderr || run.stdout}`);
    process.exit(1);
  }
  const counts = {};
  for (const result of results) {
    const normalized = relative(root, result.filePath).split(sep).join('/');
    if (normalized.startsWith('src/gallery/') || normalized.includes('/__tests__/')) continue;
    for (const message of result.messages) {
      if (!message.ruleId) continue;
      counts[message.ruleId] = (counts[message.ruleId] ?? 0) + 1;
    }
  }
  return counts;
}

const errors = [];
const counts = jsxA11yCounts();
const rules = Object.keys(baseline.jsxA11y).sort();
const foundRules = Object.keys(counts).sort();
if (JSON.stringify(rules) !== JSON.stringify(foundRules)) {
  errors.push(
    `jsx-a11y rule set changed: baseline [${rules.join(', ')}], found [${foundRules.join(', ')}]. Update eslint.config.js or the baseline.`,
  );
}
for (const [rule, allowed] of Object.entries(baseline.jsxA11y)) {
  const found = counts[rule] ?? 0;
  if (found > allowed) {
    errors.push(
      `${rule}: ${found} exceeds baseline ${allowed}. Fix a component or record an approved C3 note in tests/governance/ui-lint-baseline.json.`,
    );
  }
}
const buttonNoType = buttonWithoutTypeTotal();
if (buttonNoType > baseline.buttonNoType) {
  errors.push(
    `buttonNoType: ${buttonNoType} exceeds baseline ${baseline.buttonNoType}. Add type="button" or record an approved C3 note.`,
  );
}
const windowConfirm = patternTotal(WINDOW_CONFIRM);
if (windowConfirm > baseline.windowConfirm) {
  errors.push(
    `windowConfirm: ${windowConfirm} exceeds baseline ${baseline.windowConfirm}. Use the approved dialog pattern or record an approved C3 note.`,
  );
}
const windowAlert = patternTotal(WINDOW_ALERT);
if (windowAlert > baseline.windowAlert) {
  errors.push(
    `windowAlert: ${windowAlert} exceeds baseline ${baseline.windowAlert}. Use the approved dialog pattern or record an approved C3 note.`,
  );
}
const physical = patternTotal(PHYSICAL_DIRECTION);
if (physical > baseline.physicalDirectionClass) {
  errors.push(
    `physicalDirectionClass: ${physical} exceeds baseline ${baseline.physicalDirectionClass}. Use logical properties (ms/me/ps/pe/start/end/text-start/text-end/border-s/border-e) or record an approved C3 note.`,
  );
}
if (baseline.approvedRaiseC3Note !== undefined && baseline.approvedRaiseC3Note.trim().length <= 10) {
  errors.push('approvedRaiseC3Note is present but too short to be a real C3 note.');
}

if (errors.length > 0) {
  console.error('UI lint ratchet check failed:\n');
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(
  `UI lint ratchet OK (${files.length} files; jsx-a11y rules ${foundRules.length}; buttonNoType ${buttonNoType}/${baseline.buttonNoType}; windowConfirm ${windowConfirm}/${baseline.windowConfirm}; windowAlert ${windowAlert}/${baseline.windowAlert}; physicalDirectionClass ${physical}/${baseline.physicalDirectionClass}).`,
);
