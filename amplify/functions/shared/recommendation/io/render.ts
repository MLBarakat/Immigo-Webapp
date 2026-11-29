// F-17 PLAN-REC-01 PR-F: resolves engine keys to localized strings for the
// few server-rendered surfaces. The engine itself still emits keys only.

import type { OnboardingLanguage } from '../../../transcript/turn/mode-onboarding';
import type { ReasonParams, RecommendedAction } from '../types';
import enUS from '../../../../../src/i18n/locales/en-US/conversation.json';
import esES from '../../../../../src/i18n/locales/es-ES/conversation.json';
import frFR from '../../../../../src/i18n/locales/fr-FR/conversation.json';
import arSA from '../../../../../src/i18n/locales/ar-SA/conversation.json';

const CATALOGS: Readonly<Record<OnboardingLanguage, unknown>> = {
  'en-US': enUS,
  'es-ES': esES,
  'fr-FR': frFR,
  'ar-SA': arSA,
};

function lookup(language: OnboardingLanguage, key: string): string | null {
  let current: unknown = CATALOGS[language];
  for (const part of key.split('.')) {
    if (typeof current !== 'object' || current === null || Array.isArray(current)) return null;
    current = (current as Record<string, unknown>)[part];
  }
  return typeof current === 'string' ? current : null;
}

function paramValue(params: ReasonParams, name: string): string {
  const value = params[name];
  if (Array.isArray(value)) return value.join(', ');
  if (value === null) return '';
  return String(value);
}

export function renderRecommendationText(
  key: string,
  params: ReasonParams,
  language: OnboardingLanguage,
): string | null {
  const template = lookup(language, key);
  if (template === null) return null;
  return template.replace(/\{\{(\w+)\}\}/g, (_match, name: string) => paramValue(params, name));
}

export function renderRecommendedAction(
  action: RecommendedAction,
  language: OnboardingLanguage,
): { title: string; cta: string } | null {
  const title = lookup(language, action.titleKey);
  const cta = lookup(language, action.ctaKey);
  return title !== null && cta !== null ? { title, cta } : null;
}
