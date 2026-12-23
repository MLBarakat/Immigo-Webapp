import i18n from 'i18next';
import { getFocusCategories, getFocusCategoryLabel, type FocusCategory, type FocusTestVersion } from '../constants/focusCategories';

/**
 * Display name for a study category in the learner's language. English keeps
 * the edition-specific official titles from `focusCategories.ts`; other
 * languages read `common:focusCategories.<id>` and fall back to the English
 * name. Ids, not names, are what is stored, so this never affects saved goals.
 */
export function localizeFocusCategory(id: string, fallback: string = getFocusCategoryLabel(id)): string {
  const language = i18n.language;
  if (!language || language.startsWith('en')) return fallback;
  return i18n.t(`focusCategories.${id}`, { ns: 'common', defaultValue: fallback });
}

export function getLocalizedFocusCategories(version: FocusTestVersion): FocusCategory[] {
  return getFocusCategories(version).map((category) => ({
    id: category.id,
    label: localizeFocusCategory(category.id, category.label),
  }));
}
