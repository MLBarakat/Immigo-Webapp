import { describe, expect, it } from 'vitest';
import {
  computeDefaultLayout,
  getDefaultValue,
  heightBucketForHeight,
  normalizeLayoutPatch,
  parseWorkspaceLayout,
  LAYOUT_MAX_BYTES,
  type DeviceClass,
  type HeightBucket,
} from '../layout';

const SECTION_KEYS = [
  'left.performance', 'left.knowledgeBank', 'left.sessionAnalytics', 'left.progress',
  'left.questionMastery', 'left.dailyReports', 'left.studyBank', 'left.officialMedia',
  'right.recommendedNextStep', 'right.learningModes', 'right.learnHow', 'right.questionBank',
  'right.learningProfile', 'right.learningGoals', 'right.focusAreas', 'right.weeklyGoal',
  'right.controls',
];

describe('computeDefaultLayout (§3.5)', () => {
  const cases: Array<{
    deviceClass: DeviceClass;
    heightBucket: HeightBucket;
    expectedLeftOpen: string[];
    expectedLeftClosed: string[];
    expectedRightOpen: string[];
    expectedRightClosed: string[];
  }> = [
    {
      deviceClass: 'desktop',
      heightBucket: 'tall',
      expectedLeftOpen: ['left.performance', 'left.knowledgeBank', 'left.sessionAnalytics', 'left.progress'],
      expectedLeftClosed: ['left.questionMastery', 'left.dailyReports', 'left.studyBank', 'left.officialMedia'],
      expectedRightOpen: ['right.recommendedNextStep', 'right.learningModes', 'right.learnHow', 'right.questionBank', 'right.focusAreas', 'right.weeklyGoal'],
      expectedRightClosed: ['right.learningProfile', 'right.learningGoals', 'right.controls'],
    },
    {
      deviceClass: 'desktop',
      heightBucket: 'short',
      expectedLeftOpen: ['left.performance', 'left.knowledgeBank'],
      expectedLeftClosed: ['left.sessionAnalytics', 'left.progress', 'left.questionMastery', 'left.dailyReports', 'left.studyBank', 'left.officialMedia'],
      expectedRightOpen: ['right.recommendedNextStep', 'right.learningModes', 'right.learnHow'],
      expectedRightClosed: ['right.questionBank', 'right.learningProfile', 'right.learningGoals', 'right.focusAreas', 'right.weeklyGoal', 'right.controls'],
    },
    {
      deviceClass: 'desktop',
      heightBucket: 'veryShort',
      expectedLeftOpen: ['left.knowledgeBank'],
      expectedLeftClosed: ['left.performance', 'left.sessionAnalytics', 'left.progress', 'left.questionMastery', 'left.dailyReports', 'left.studyBank', 'left.officialMedia'],
      expectedRightOpen: ['right.learningModes', 'right.learnHow'],
      expectedRightClosed: ['right.recommendedNextStep', 'right.questionBank', 'right.learningProfile', 'right.learningGoals', 'right.focusAreas', 'right.weeklyGoal', 'right.controls'],
    },
    {
      deviceClass: 'mobile',
      heightBucket: 'short',
      expectedLeftOpen: ['left.performance'],
      expectedLeftClosed: ['left.knowledgeBank', 'left.sessionAnalytics', 'left.progress', 'left.questionMastery', 'left.dailyReports', 'left.studyBank', 'left.officialMedia'],
      expectedRightOpen: ['right.recommendedNextStep', 'right.learnHow'],
      expectedRightClosed: ['right.learningModes', 'right.questionBank', 'right.learningProfile', 'right.learningGoals', 'right.focusAreas', 'right.weeklyGoal', 'right.controls'],
    },
    {
      deviceClass: 'mobile',
      heightBucket: 'veryShort',
      expectedLeftOpen: [],
      expectedLeftClosed: ['left.performance', 'left.knowledgeBank', 'left.sessionAnalytics', 'left.progress', 'left.questionMastery', 'left.dailyReports', 'left.studyBank', 'left.officialMedia'],
      expectedRightOpen: ['right.learnHow'],
      expectedRightClosed: ['right.recommendedNextStep', 'right.learningModes', 'right.questionBank', 'right.learningProfile', 'right.learningGoals', 'right.focusAreas', 'right.weeklyGoal', 'right.controls'],
    },
  ];

  for (const c of cases) {
    it(`returns §3.5 defaults for ${c.deviceClass} × ${c.heightBucket}`, () => {
      const result = computeDefaultLayout(c.deviceClass, c.heightBucket);

      for (const key of c.expectedLeftOpen) expect(result.left[key]).toBe(true);
      for (const key of c.expectedLeftClosed) expect(result.left[key]).toBe(false);
      for (const key of c.expectedRightOpen) expect(result.right[key]).toBe(true);
      for (const key of c.expectedRightClosed) expect(result.right[key]).toBe(false);
    });
  }

  it('uses positive panel keys: desktop panels default to open (left.open / right.open)', () => {
    const desktop = computeDefaultLayout('desktop', 'tall');
    expect(desktop.left['left.open']).toBe(true);
    expect(desktop.right['right.open']).toBe(true);
    expect(desktop.left).not.toHaveProperty('left.collapsed');
    expect(desktop.right).not.toHaveProperty('right.collapsed');
  });

  it('never defines panel open keys for mobile (mobile uses tabs)', () => {
    for (const hb of ['tall', 'short', 'veryShort'] as HeightBucket[]) {
      const mobile = computeDefaultLayout('mobile', hb);
      expect(mobile.left).not.toHaveProperty('left.open');
      expect(mobile.right).not.toHaveProperty('right.open');
    }
  });

  it('compact desktop (560–639px) starts Learning Modes collapsed and keeps the other short-bucket defaults', () => {
    const compact = computeDefaultLayout('desktop', 'compact');
    expect(compact.right['right.learningModes']).toBe(false);
    expect(compact.right['right.recommendedNextStep']).toBe(true);
    expect(compact.right['right.learnHow']).toBe(true);
    expect(compact.left['left.performance']).toBe(true);
    expect(computeDefaultLayout('desktop', 'short').right['right.learningModes']).toBe(true);
  });

  it('places the new keys per §4.5: progress open on tall, Coverage collapsed, Weekly Goal inside collapsed goals', () => {
    const tall = computeDefaultLayout('desktop', 'tall');
    expect(tall.left['left.progress']).toBe(true);
    expect(tall.left['left.questionMastery']).toBe(false);
    expect(tall.right['right.learnHow']).toBe(true);
    expect(tall.right['right.focusAreas']).toBe(true);
    expect(tall.right['right.weeklyGoal']).toBe(true);
    expect(tall.right['right.learningGoals']).toBe(false);
  });

  it('drops the retired left.masteryDetails key from every bucket', () => {
    for (const dc of ['desktop', 'mobile'] as DeviceClass[]) {
      for (const hb of ['tall', 'short', 'compact', 'veryShort'] as HeightBucket[]) {
        const result = computeDefaultLayout(dc, hb);
        expect(result.left).not.toHaveProperty('left.masteryDetails');
      }
    }
    expect(normalizeLayoutPatch('desktop', { 'left.masteryDetails': true })).toEqual({});
  });

  it('defines every section key for both device classes', () => {
    for (const dc of ['desktop', 'mobile'] as DeviceClass[]) {
      for (const hb of ['tall', 'short', 'compact', 'veryShort'] as HeightBucket[]) {
        const result = computeDefaultLayout(dc, hb);
        for (const key of SECTION_KEYS) {
          const deviceMap = key.startsWith('left.') ? result.left : result.right;
          expect(typeof deviceMap[key]).toBe('boolean');
        }
      }
    }
  });

  it('getDefaultValue returns undefined for keys that have no default', () => {
    expect(getDefaultValue('mobile', 'short', 'left.open')).toBeUndefined();
    expect(getDefaultValue('desktop', 'tall', 'left.open')).toBe(true);
    expect(getDefaultValue('desktop', 'tall', 'not.a.key')).toBeUndefined();
  });
});

describe('heightBucketForHeight (R1 step 8)', () => {
  it('maps heights to the three buckets and never to a mobile bucket', () => {
    expect(heightBucketForHeight(900)).toBe('tall');
    expect(heightBucketForHeight(780)).toBe('tall');
    expect(heightBucketForHeight(779)).toBe('short');
    expect(heightBucketForHeight(640)).toBe('short');
    expect(heightBucketForHeight(639)).toBe('compact');
    expect(heightBucketForHeight(600)).toBe('compact');
    expect(heightBucketForHeight(560)).toBe('compact');
    expect(heightBucketForHeight(559)).toBe('veryShort');
    expect(heightBucketForHeight(400)).toBe('veryShort');
  });
});

describe('parseWorkspaceLayout (D-5, shared parser)', () => {
  const valid = {
    v: 1,
    desktop: { 'left.open': false, 'left.performance': true },
    mobile: { 'right.recommendedNextStep': false },
  };

  it('accepts a parsed object', () => {
    expect(parseWorkspaceLayout(valid)).toEqual(valid);
  });

  it('accepts a JSON string (jsonb may arrive as text)', () => {
    expect(parseWorkspaceLayout(JSON.stringify(valid))).toEqual(valid);
  });

  it('returns null for null, undefined, numbers, arrays and garbage strings without throwing', () => {
    expect(parseWorkspaceLayout(null)).toBeNull();
    expect(parseWorkspaceLayout(undefined)).toBeNull();
    expect(parseWorkspaceLayout(42)).toBeNull();
    expect(parseWorkspaceLayout([1, 2])).toBeNull();
    expect(parseWorkspaceLayout('{not json')).toBeNull();
    expect(parseWorkspaceLayout('')).toBeNull();
  });

  it('returns null for an unknown version or a non-numeric version', () => {
    expect(parseWorkspaceLayout({ ...valid, v: 2 })).toBeNull();
    expect(parseWorkspaceLayout({ ...valid, v: '1' })).toBeNull();
    expect(parseWorkspaceLayout({ desktop: {}, mobile: {} })).toBeNull();
  });

  it('drops non-boolean values and unknown keys on read', () => {
    const parsed = parseWorkspaceLayout({
      v: 1,
      desktop: { 'left.performance': 'yes', 'left.open': 0, 'left.legacyCollapsed': true, 'left.studyBank': true },
      mobile: { 'right.controls': null },
    });
    expect(parsed).toEqual({ v: 1, desktop: { 'left.studyBank': true }, mobile: {} });
  });

  it('drops *.open keys from the mobile map on read', () => {
    const parsed = parseWorkspaceLayout({ v: 1, desktop: {}, mobile: { 'left.open': false, 'left.performance': false } });
    expect(parsed?.mobile).toEqual({ 'left.performance': false });
  });

  it('treats a non-object device map as empty', () => {
    expect(parseWorkspaceLayout({ v: 1, desktop: 'oops', mobile: null })).toEqual({ v: 1, desktop: {}, mobile: {} });
  });

  it('rejects a string larger than the 4 KB cap without parsing it', () => {
    const big = JSON.stringify({ v: 1, desktop: { 'left.performance': true }, pad: 'x'.repeat(LAYOUT_MAX_BYTES) });
    expect(parseWorkspaceLayout(big)).toBeNull();
  });
});

describe('normalizeLayoutPatch', () => {
  it('keeps booleans for allowed keys on desktop, including open keys', () => {
    expect(normalizeLayoutPatch('desktop', { 'left.open': false, 'left.performance': true })).toEqual({
      'left.open': false,
      'left.performance': true,
    });
  });

  it('persists the coverage details key on both device classes (L-5)', () => {
    expect(
      normalizeLayoutPatch('desktop', { 'left.questionMastery.details': true }),
    ).toEqual({ 'left.questionMastery.details': true });
    expect(
      normalizeLayoutPatch('mobile', { 'left.questionMastery.details': false }),
    ).toEqual({ 'left.questionMastery.details': false });
  });

  it('drops open keys and non-booleans on mobile and unknown keys everywhere', () => {
    expect(
      normalizeLayoutPatch('mobile', { 'left.open': false, 'right.controls': 'no', 'left.legacy': true, 'right.controls ': true }),
    ).toEqual({});
  });
});
