import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { countLadder, toLadder } from '../statusLadder';

describe('status ladder (T1.19)', () => {
  it('maps all six engine statuses to the four learner states', () => {
    expect(toLadder('unseen')).toBe('notStarted');
    expect(toLadder('learning')).toBe('learning');
    expect(toLadder('shaky')).toBe('learning');
    expect(toLadder('solid')).toBe('strong');
    expect(toLadder('mastered')).toBe('strong');
    expect(toLadder('lapsed')).toBe('reviewAgain');
  });

  it('sums engine status counts through the ladder', () => {
    expect(countLadder({ unseen: 3, learning: 1, shaky: 2, solid: 4, mastered: 1, lapsed: 5 })).toEqual({
      notStarted: 3,
      learning: 3,
      strong: 5,
      reviewAgain: 5,
    });
  });

  it('uses the status palette tokens in status bars and charts, never emerald or amber', () => {
    const roots = [
      path.join(process.cwd(), 'src', 'components', 'analytics'),
      path.join(process.cwd(), 'src', 'components', 'charts'),
      path.join(process.cwd(), 'src', 'utils', 'statusLadder.ts'),
    ];
    const offenders: string[] = [];
    const check = (full: string) => {
      const source = readFileSync(full, 'utf8');
      if (/(?:bg|text|fill|stroke)-(emerald|amber)-\d00/.test(source)) {
        offenders.push(path.relative(process.cwd(), full));
      }
    };
    const walk = (full: string) => {
      if (statSync(full).isDirectory()) {
        for (const entry of readdirSync(full)) walk(path.join(full, entry));
      } else if (full.endsWith('.tsx') || full.endsWith('.ts')) {
        check(full);
      }
    };
    for (const root of roots) walk(root);
    expect(offenders).toEqual([]);
  });
});
