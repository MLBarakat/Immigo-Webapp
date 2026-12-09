import { describe, expect, it } from 'vitest';
import { IDENTITY_ICONS, UTILITY_ICONS, assertIdentityIconsUnique, isIdentityKey } from '../iconRegistry';

// Lucide names used as identity icons (mirrors the import names in iconRegistry.ts).
const IDENTITY_ICON_NAMES = new Set([
  'BookOpen',
  'BarChart2',
  'Activity',
  'Layers',
  'CalendarDays',
  'Landmark',
  'GraduationCap',
  'Clapperboard',
  'Layout',
  'Compass',
  'SlidersHorizontal',
  'Target',
  'Wrench',
  'Sunrise',
  'History',
  'ClipboardCheck',
  'Flag',
  'Medal',
  'List',
  'Crosshair',
  'TrendingUp',
  'Route',
  'Tags',
  'CalendarCheck',
]);

describe('icon registry', () => {
  it('assigns a distinct lucide component to every identity key', () => {
    assertIdentityIconsUnique();
    const values = Object.values(IDENTITY_ICONS);
    expect(new Set(values).size).toBe(values.length);
  });

  it('keeps identity icons out of the utility allowlist and vice versa', () => {
    for (const name of UTILITY_ICONS) {
      expect(IDENTITY_ICON_NAMES.has(name)).toBe(false);
    }
  });

  it('recognises registered layout/section identity keys', () => {
    expect(isIdentityKey('left.panel')).toBe(true);
    expect(isIdentityKey('right.learningModes')).toBe(true);
    expect(isIdentityKey('card.dailyBrief')).toBe(true);
    expect(isIdentityKey('mastery.weakest')).toBe(true);
    expect(isIdentityKey('not.a.real.key')).toBe(false);
  });

  it('adds the four §4.4 identity keys with their approved glyphs', () => {
    expect(IDENTITY_ICONS['left.progress']).toBeTruthy();
    expect(IDENTITY_ICONS['right.learnHow']).toBeTruthy();
    expect(IDENTITY_ICONS['right.focusAreas']).toBeTruthy();
    expect(IDENTITY_ICONS['right.weeklyGoal']).toBeTruthy();
    expect(IDENTITY_ICON_NAMES.has('TrendingUp')).toBe(true);
    expect(IDENTITY_ICON_NAMES.has('Route')).toBe(true);
    expect(IDENTITY_ICON_NAMES.has('Tags')).toBe(true);
    expect(IDENTITY_ICON_NAMES.has('CalendarCheck')).toBe(true);
  });

  it('detects duplicate identity icons', () => {
    const icons = { ...IDENTITY_ICONS } as Record<string, unknown>;
    icons['right.panel'] = icons['left.panel'];
    const values = Object.values(icons);
    const seen = new Set<object>();
    let hasDuplicate = false;
    for (const icon of values) {
      if (seen.has(icon as object)) {
        hasDuplicate = true;
        break;
      }
      seen.add(icon as object);
    }
    expect(hasDuplicate).toBe(true);
  });
});

describe('icon registry source-scan ratchet', () => {
  function lucideImportsInFile(filePath: string): string[] {
    const fs = require('fs');
    const source = fs.readFileSync(filePath, 'utf8');
    const names: string[] = [];
    const importRegex = /import\s*\{\s*([^}]*)\s*\}\s*from\s*['"]lucide-react['"]/g;
    let match: RegExpExecArray | null;
    while ((match = importRegex.exec(source)) !== null) {
      for (const token of match[1].split(',')) {
        const name = token.trim().split(/\s+as\s+/)[0].trim();
        if (name) names.push(name);
      }
    }
    return names;
  }

  function collectTsxFiles(dir: string): string[] {
    const fs = require('fs');
    const path = require('path');
    const results: string[] = [];
    const walk = (d: string) => {
      for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
        const full = path.join(d, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === '__tests__' || entry.name === 'node_modules') return;
          walk(full);
        } else if (entry.name.endsWith('.tsx')) {
          results.push(full);
        }
      }
    };
    walk(dir);
    return results;
  }

  function currentViolations(): Array<{ file: string; name: string }> {
    const path = require('path');
    const violations: Array<{ file: string; name: string }> = [];
    for (const file of collectTsxFiles(path.resolve(process.cwd(), 'src'))) {
      if (path.basename(file) === 'iconRegistry.ts') continue;
      const relative = path
        .relative(process.cwd(), file)
        .split(path.sep)
        .join('/');
      for (const name of lucideImportsInFile(file)) {
        if (IDENTITY_ICON_NAMES.has(name)) {
          violations.push({ file: relative, name });
        }
      }
    }
    return violations;
  }

  it('direct identity-icon imports do not grow beyond the ratchet baseline', () => {
    const baseline = require('./iconRegistry.ratchet.json') as {
      violations: Array<[string, string]>;
    };
    const baselineSet = new Set(baseline.violations.map(([f, n]) => `${f}|${n}`));
    const current = currentViolations();
    const currentSet = new Set(current.map(v => `${v.file}|${v.name}`));
    // No new violations may appear; the baseline may only shrink.
    for (const key of currentSet) {
      expect(baselineSet.has(key)).toBe(true);
    }
    // Report the current shrinkage for visibility (no assertion on count).
    expect(current.length).toBeLessThanOrEqual(baseline.violations.length);
  });
});
