import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * F-19 Phase 0A card-action ratchet (plan §3A.2 step 5).
 *
 * Governed paths: src/components/cards/** and src/components/activity/**.
 * A file not listed in ALLOWLIST must render zero raw `<button`. An allowlisted
 * file may not exceed its baseline. The baseline can only fall: lower a number
 * when a migration lands; never raise one without an owner-approved spec delta.
 */

const root = resolve(__dirname, '../..');
const GOVERNED_DIRS = ['src/components/cards', 'src/components/activity'];

const ALLOWLIST: Record<string, number> = {
  // Migrated to the shared Button primitive in Phase 1B (N-01): baseline is 0 (no raw <button>).
  'src/components/cards/CardActionGrid.tsx': 0,
  // Approved header controls: dismiss X (raw button) and Details toggle (D4/D5).
  'src/components/cards/CardFrame.tsx': 2,
  // Exempt chip (D6): changes to <span> in a later change.
  'src/components/cards/ReasonChips.tsx': 1,
  // Activity exit control in the composer (not a card action row).
  'src/components/activity/ActivityExitButton.tsx': 1,
  // Migrated in Phase 0A (D1/D2/D3/D11): baseline is 0 (no raw <button>).
  'src/components/cards/DailyBriefCard.tsx': 0,
  'src/components/cards/SessionSummaryCard.tsx': 0,
  // Interview Report body is in scope for action rows; close and scorecard toggle are exempt (D10).
  'src/components/cards/report/InterviewReportContent.tsx': 1,
  'src/components/cards/report/ReportDecision.tsx': 1,
  'src/components/cards/report/ReportScorecard.tsx': 1,
  // Separate notice contract (D7): own buttons stay outside CardActionGrid.
  'src/components/activity/InterviewPausedNotice.tsx': 2,
};

function countRawButtons(content: string): number {
  return (content.match(/<button\b/g) ?? []).length;
}

function walkTsx(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolute = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__') continue;
      files.push(...walkTsx(absolute));
      continue;
    }
    if (entry.isFile() && entry.name.endsWith('.tsx') && !entry.name.includes('.test.')) {
      files.push(absolute);
    }
  }
  return files;
}

const governedFiles = GOVERNED_DIRS.flatMap((dir) => {
  const absolute = resolve(root, dir);
  return statSync(absolute, { throwIfNoEntry: false })?.isDirectory() ? walkTsx(absolute) : [];
}).map((absolute) => relative(root, absolute).split('\\').join('/'));

describe('F-19 card-action ratchet (raw <button budget)', () => {
  it('no governed file outside the allowlist renders a raw <button', () => {
    const violations: string[] = [];
    for (const filePath of governedFiles) {
      if (filePath in ALLOWLIST) continue;
      const count = countRawButtons(readFileSync(resolve(root, filePath), 'utf8'));
      if (count > 0) {
        violations.push(`${filePath}: ${count} raw <button> not in the allowlist (use CardActionGrid)`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('allowlisted files do not exceed their raw <button baseline (baseline can only fall)', () => {
    const violations: string[] = [];
    for (const [filePath, baseline] of Object.entries(ALLOWLIST)) {
      const count = countRawButtons(readFileSync(resolve(root, filePath), 'utf8'));
      if (count > baseline) {
        violations.push(`${filePath}: ${count} raw <button> exceeds baseline of ${baseline}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('every allowlisted file exists on disk', () => {
    const missing = Object.keys(ALLOWLIST).filter((p) => !existsSync(resolve(root, p)));
    expect(missing).toEqual([]);
  });

  it('CardActions.tsx is retired (D13)', () => {
    expect(existsSync(resolve(root, 'src/components/cards/CardActions.tsx'))).toBe(false);
    expect(existsSync(resolve(root, 'src/components/cards/__tests__/CardActions.test.tsx'))).toBe(false);
  });
});
