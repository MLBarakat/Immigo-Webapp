#!/usr/bin/env node
/**
 * Visual baseline change check (plan §9.2, D7).
 *
 * A PR that changes a screenshot baseline under `__screenshots__/` must:
 *   1. carry the `visual-change` PR label, and
 *   2. link a UI spec change (`docs/ui-spec/**`) or contain a C3 note
 *      in the PR body.
 *
 * Usage:
 *   node scripts/check-visual-baseline-change.mjs [options]
 *
 * Options:
 *   --changed-files <a,b|newline list>  Changed paths (default: env VISUAL_CHANGED_FILES, then git diff)
 *   --labels <a,b>                      PR labels (default: env PR_LABELS)
 *   --note <text>                       PR body (default: env PR_BODY)
 *   --base <ref>                        Base git ref for the fallback diff
 *                                       (default: env VISUAL_BASE_REF, GITHUB_BASE_SHA, origin/dev)
 *
 * Exit code 0 when the policy holds, 1 when it fails, 2 on a usage error.
 */
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);

function argValue(name) {
  const index = args.indexOf(name);
  if (index === -1) return undefined;
  return args[index + 1] ?? '';
}

if (args.includes('--help') || args.includes('-h')) {
  console.log(
    'Usage: node scripts/check-visual-baseline-change.mjs '
      + '[--changed-files a,b] [--labels a,b] [--note text] [--base ref]',
  );
  process.exit(0);
}

function parseList(value) {
  return String(value ?? '')
    .split(/[,\n]/)
    .map((item) => item.trim().replace(/\\/g, '/'))
    .filter(Boolean);
}

function changedFiles() {
  const direct = argValue('--changed-files') ?? process.env.VISUAL_CHANGED_FILES;
  if (direct !== undefined && direct.trim() !== '') return parseList(direct);
  const base = argValue('--base')
    ?? process.env.VISUAL_BASE_REF
    ?? process.env.GITHUB_BASE_SHA
    ?? 'origin/dev';
  try {
    const output = execFileSync('git', ['diff', '--name-only', `${base}...HEAD`], {
      encoding: 'utf8',
    });
    return parseList(output);
  } catch (error) {
    console.error(
      `Could not read changed files from git (base "${base}"). `
        + 'Pass --changed-files or fetch the base ref. '
        + String(error?.message ?? error),
    );
    process.exit(2);
  }
}

const REQUIRED_LABEL = 'visual-change';
const files = changedFiles();
const labels = parseList(argValue('--labels') ?? process.env.PR_LABELS).map((label) => label.toLowerCase());
const note = argValue('--note') ?? process.env.PR_BODY ?? '';

const screenshotChanges = files.filter(
  (file) => file.includes('__screenshots__/') && /\.(png|jpe?g|webp)$/i.test(file),
);

if (screenshotChanges.length === 0) {
  console.log('No screenshot baseline changes detected. ok');
  process.exit(0);
}

const hasLabel = labels.includes(REQUIRED_LABEL);
const hasSpecChange = files.some(
  (file) => file.startsWith('docs/ui-spec/') && file.endsWith('.md'),
);
const hasC3Note = /\bC3\b/.test(note);

const errors = [];
if (!hasLabel) {
  errors.push(
    `Screenshot baselines changed (${screenshotChanges.length} file(s)) without the "${REQUIRED_LABEL}" PR label.`,
  );
}
if (!hasSpecChange && !hasC3Note) {
  errors.push(
    'Screenshot baselines changed without a linked UI spec change (docs/ui-spec/**) '
      + 'or a C3 note in the PR body.',
  );
}

if (errors.length > 0) {
  console.error(errors.join('\n'));
  process.exit(1);
}

console.log(
  `Screenshot baseline change approved by label "${REQUIRED_LABEL}", a UI spec change or C3 note. ok`,
);
