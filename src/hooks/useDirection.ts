import { useTranslation } from 'react-i18next';

/**
 * Returns 'rtl' only for the Arabic locale (ar-SA); 'ltr' otherwise.
 * Follows the existing app convention (see src/i18n index getLanguageDirection).
 */
export function useDirection(): 'rtl' | 'ltr' {
  const { i18n } = useTranslation('conversation');
  return i18n.language === 'ar-SA' ? 'rtl' : 'ltr';
}
