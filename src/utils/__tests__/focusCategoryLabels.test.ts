import { afterEach, describe, expect, it } from 'vitest';
import i18n from '../../i18n';
import { getLocalizedFocusCategories, localizeFocusCategory } from '../focusCategoryLabels';
import { safeReasonParams } from '../reasonParams';

afterEach(async () => {
  await i18n.changeLanguage('en-US');
});

describe('localized study category names', () => {
  it('keeps the edition-specific English titles in English', () => {
    expect(getLocalizedFocusCategories('2020').find((c) => c.id === 'recent-history')?.label)
      .toBe('Recent American History and Other Important Historical Information');
    expect(localizeFocusCategory('1800s', 'The 1800s')).toBe('The 1800s');
  });

  it.each([
    ['es-ES', 'Derechos y responsabilidades'],
    ['fr-FR', 'Droits et responsabilités'],
    ['ar-SA', 'الحقوق والمسؤوليات'],
  ])('shows %s names in the picker and in recommendation reasons', async (language, expected) => {
    await i18n.changeLanguage(language);
    expect(getLocalizedFocusCategories('2020').find((c) => c.id === 'rights-and-responsibilities')?.label).toBe(expected);
    expect(safeReasonParams({ categoryIds: ['rights-and-responsibilities'] }).categoryIds).toBe(expected);
  });

  it('falls back to the given English title for an unknown id', async () => {
    await i18n.changeLanguage('es-ES');
    expect(localizeFocusCategory('mystery', 'Mystery topic')).toBe('Mystery topic');
  });
});
