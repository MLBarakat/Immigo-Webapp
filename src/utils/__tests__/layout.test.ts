import { describe, expect, it } from 'vitest';
import {
  computeDefaultLayout,
  layoutDefaultsToWorkspace,
  type DeviceClass,
  type HeightBucket,
  type LayoutDefaults,
} from '../layout';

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
      expectedLeftOpen: ['left.performance', 'left.knowledgeBank', 'left.sessionAnalytics', 'left.questionMastery'],
      expectedLeftClosed: ['left.masteryDetails', 'left.dailyReports', 'left.studyBank', 'left.officialMedia'],
      expectedRightOpen: ['right.recommendedNextStep', 'right.learningModes', 'right.questionBank'],
      expectedRightClosed: ['right.learningProfile', 'right.learningGoals', 'right.controls'],
    },
    {
      deviceClass: 'desktop',
      heightBucket: 'short',
      expectedLeftOpen: ['left.performance', 'left.knowledgeBank'],
      expectedLeftClosed: ['left.sessionAnalytics', 'left.questionMastery', 'left.masteryDetails', 'left.dailyReports', 'left.studyBank', 'left.officialMedia'],
      expectedRightOpen: ['right.recommendedNextStep', 'right.learningModes'],
      expectedRightClosed: ['right.questionBank', 'right.learningProfile', 'right.learningGoals', 'right.controls'],
    },
    {
      deviceClass: 'mobile',
      heightBucket: 'mobile',
      expectedLeftOpen: ['left.performance'],
      expectedLeftClosed: ['left.knowledgeBank', 'left.sessionAnalytics', 'left.questionMastery', 'left.masteryDetails', 'left.dailyReports', 'left.studyBank', 'left.officialMedia'],
      expectedRightOpen: ['right.recommendedNextStep'],
      expectedRightClosed: ['right.learningModes', 'right.questionBank', 'right.learningProfile', 'right.learningGoals', 'right.controls'],
    },
    {
      deviceClass: 'mobile',
      heightBucket: 'veryShort',
      expectedLeftOpen: [],
      expectedLeftClosed: ['left.performance', 'left.knowledgeBank', 'left.sessionAnalytics', 'left.questionMastery', 'left.masteryDetails', 'left.dailyReports', 'left.studyBank', 'left.officialMedia'],
      expectedRightOpen: [],
      expectedRightClosed: ['right.recommendedNextStep', 'right.learningModes', 'right.questionBank', 'right.learningProfile', 'right.learningGoals', 'right.controls'],
    },
  ];

  for (const c of cases) {
    it(`returns §3.5 defaults for ${c.deviceClass} × ${c.heightBucket}`, () => {
      const result = computeDefaultLayout(c.deviceClass, c.heightBucket);

      for (const key of c.expectedLeftOpen) {
        expect(result.left[key]).toBe(true);
      }
      for (const key of c.expectedLeftClosed) {
        expect(result.left[key]).toBe(false);
      }
      for (const key of c.expectedRightOpen) {
        expect(result.right[key]).toBe(true);
      }
      for (const key of c.expectedRightClosed) {
        expect(result.right[key]).toBe(false);
      }
    });
  }

  it('never returns undefined for any key in the §3.4 schema', () => {
    const allKeys = [
      'left.collapsed', 'right.collapsed',
      'left.performance', 'left.knowledgeBank', 'left.sessionAnalytics', 'left.questionMastery',
      'left.masteryDetails', 'left.dailyReports', 'left.studyBank', 'left.officialMedia',
      'right.recommendedNextStep', 'right.learningModes', 'right.questionBank',
      'right.learningProfile', 'right.learningGoals', 'right.controls',
    ];
    for (const dc of ['desktop', 'mobile'] as DeviceClass[]) {
      for (const hb of ['tall', 'short', 'mobile', 'veryShort'] as HeightBucket[]) {
        const result = computeDefaultLayout(dc, hb);
        for (const key of allKeys) {
          const deviceMap = key.startsWith('left.') ? result.left : result.right;
          expect(deviceMap[key]).toBeDefined();
        }
      }
    }
  });
});

describe('layoutDefaultsToWorkspace', () => {
  it('converts LayoutDefaults to WorkspaceLayout shape', () => {
    const defaults: LayoutDefaults = {
      left: { 'left.performance': true, 'left.knowledgeBank': false },
      right: { 'right.recommendedNextStep': true, 'right.learningModes': false },
    };
    const workspace = layoutDefaultsToWorkspace(defaults);
    expect(workspace.v).toBe(1);
    expect(workspace.desktop).toEqual({ 'left.performance': true, 'left.knowledgeBank': false });
    expect(workspace.mobile).toEqual({ 'right.recommendedNextStep': true, 'right.learningModes': false });
  });
});
