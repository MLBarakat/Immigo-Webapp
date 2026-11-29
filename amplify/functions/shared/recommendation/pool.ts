// F-17 PLAN-REC-01 PR-06: version, 65/20 list and focus pool resolution.

import { expandCategoryIds, getBank } from './bankAdapter';
import { resolveExamFormatId } from './examFormats';
import { toMillis } from './time';
import type { LearnerSnapshot, PoolResolution, SimulationMode, TestVersion } from './types';

/** First match wins: newer explicit setting, filing answer, stored setting, default. */
export function resolveTestVersion(snapshot: LearnerSnapshot): TestVersion {
  const { questionBankTestVersion, settingsUpdatedAt } = snapshot.settings;
  const profileUpdatedAt = snapshot.profile.learningProfileUpdatedAt;

  if (questionBankTestVersion && settingsUpdatedAt
    && (!profileUpdatedAt || toMillis(settingsUpdatedAt) > toMillis(profileUpdatedAt))) {
    return questionBankTestVersion;
  }

  switch (snapshot.profile.n400FilingWindow) {
    case 'before_2025_10_20':
      return '2008';
    case 'on_or_after_2025_10_20':
    case 'not_filed':
      return '2020';
    default:
      break;
  }

  return questionBankTestVersion ?? '2020';
}

export function resolvePool(snapshot: LearnerSnapshot, mode: SimulationMode): PoolResolution {
  const version = resolveTestVersion(snapshot);
  const bank = getBank(version);
  const asteriskCount = bank.items.filter((item) => item.asterisk).length;
  const format = resolveExamFormatId({
    version,
    specialListRequested: snapshot.profile.ageResidencyException === 'special_65_20',
    asteriskCount,
  });

  let items = format.id === 'special_65_20'
    ? bank.items.filter((item) => item.asterisk)
    : bank.items.slice();

  if (mode !== 'standard' && snapshot.settings.learningGoal) {
    const wanted = new Set<string>();
    for (const chunk of snapshot.settings.learningGoal.split(';')) {
      for (const id of expandCategoryIds(chunk, version)) {
        wanted.add(id);
      }
    }
    if (wanted.size > 0) {
      const filtered = items.filter((item) => item.studyCategoryId !== null
        && wanted.has(item.studyCategoryId));
      if (filtered.length > 0) items = filtered;
    }
  }

  const jurisdictionDependentCount = items.filter((item) => item.jurisdictionDependent).length;
  return {
    version,
    kind: format.id === 'special_65_20' ? 'special_65_20' : 'full',
    formatId: format.id,
    items,
    jurisdictionDependentCount,
    needsLocationState: snapshot.settings.locationState === null && jurisdictionDependentCount > 0,
    needsTestVersionConfirmation: snapshot.profile.n400FilingWindow === 'unsure',
    specialListUnavailable: format.specialListUnavailable,
  };
}
