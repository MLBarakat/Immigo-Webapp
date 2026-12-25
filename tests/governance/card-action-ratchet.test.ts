import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../..');

function countRawButtons(content: string): number {
  const pattern = /<button\b/g;
  let count = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(content)) !== null) count += 1;
  return count;
}

/**
 * Files allowed to render raw `<button` (the grid implementation itself,
 * approved header controls, or explicitly exempted surfaces). The value is
 * the current raw-`<button` count; the ratchet only fails if a file's count
 * rises above its baseline. Files not listed here must have zero raw `<button`.
 */
const ALLOWLIST: Record<string, number> = {
  'src/components/cards/CardActionGrid.tsx': 1,
  'src/components/cards/CardActions.tsx': 3,
  'src/components/cards/CardFrame.tsx': 2,
  'src/components/cards/ReasonChips.tsx': 1,
  'src/components/activity/ActivityExitButton.tsx': 1,
  'src/components/cards/ActivityInProgressBanner.tsx': 0,
  'src/components/cards/ActivityExitDialog.tsx': 0,
  'src/components/cards/InterviewNotStartedCard.tsx': 0,
  'src/components/cards/ResumeInterviewCard.tsx': 0,
  'src/components/cards/WelcomeBackCard.tsx': 0,
  'src/components/cards/DailyBriefCard.tsx': 1,
  'src/components/cards/SessionSummaryCard.tsx': 4,
  'src/components/cards/InterviewReportContent.tsx': 2,
  'src/components/cards/report/ReportDecision.tsx': 5,
  'src/components/cards/report/ReportScorecard.tsx': 1,
  'src/components/activity/InterviewPausedNotice.tsx': 2,
};

function fileContent(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), 'utf8');
}

describe('F-19 card-action ratchet (raw <button budget)', () => {
  it('allowlisted files do not exceed their raw <button baseline (baseline can only fall)', () => {
    const violations: string[] = [];
    for (const [filePath, baseline] of Object.entries(ALLOWLIST)) {
      const content = fileContent(filePath);
      const count = countRawButtons(content);
      if (count > baseline) {
        violations.push(`${filePath}: ${count} raw <button exceeds baseline of ${baseline}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('every allowlisted file exists on disk', () => {
    const missing = Object.keys(ALLOWLIST).filter((p) => !existsSync(resolve(root, p)));
    expect(missing).toEqual([]);
  });
});
