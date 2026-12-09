import { describe, expect, it } from 'vitest';
import enUS from '../../../i18n/locales/en-US/conversation.json';
import esES from '../../../i18n/locales/es-ES/conversation.json';
import frFR from '../../../i18n/locales/fr-FR/conversation.json';
import arSA from '../../../i18n/locales/ar-SA/conversation.json';

/** Structured help: same keys and option counts in all four locales; every string non-empty; ar-SA in Arabic script. */

const LOCALES = { 'en-US': enUS, 'es-ES': esES, 'fr-FR': frFR, 'ar-SA': arSA } as const;
const IDS = ['performance', 'knowledgeBank', 'recommendedNextStep', 'learningModes', 'learningProfile', 'learningGoals'];
const LABEL_KEYS = ['optionsLabel', 'whenToUseLabel', 'goodToKnowLabel', 'closeLabel'];
const ARABIC = /[؀-ۿ]/;

type Content = Record<string, unknown> & {
  aboutLabel: string;
  title: string;
  purpose: string;
  whenToUse: string;
  goodToKnow: string;
  options?: Array<{ label: string; meaning: string }>;
};

function contentOf(locale: keyof typeof LOCALES, id: string): Content {
  const help = (LOCALES[locale].workspace as unknown as { help: { content: Record<string, Content> } }).help;
  return help.content[id];
}

function str(content: object, field: string): string {
  return (content as Record<string, string>)[field];
}

function labelsOf(locale: keyof typeof LOCALES): Record<string, string> {
  const help = (LOCALES[locale].workspace as unknown as { help: Record<string, string> }).help;
  return help;
}

describe('structured help content parity (T-1.19)', () => {
  it('has every help id in all four locales', () => {
    for (const locale of Object.keys(LOCALES) as Array<keyof typeof LOCALES>) {
      for (const id of IDS) {
        expect(contentOf(locale, id), `${locale} ${id}`).toBeDefined();
      }
    }
  });

  it('has the same option count and the same required fields in every locale', () => {
    for (const id of IDS) {
      const base = contentOf('en-US', id);
      for (const locale of Object.keys(LOCALES) as Array<keyof typeof LOCALES>) {
        const other = contentOf(locale, id);
        expect(other.options?.length ?? 0, `${locale} ${id} options`).toBe(base.options?.length ?? 0);
        for (const field of ['aboutLabel', 'title', 'purpose', 'whenToUse', 'goodToKnow']) {
          expect(typeof str(other, field), `${locale} ${id}.${field}`).toBe('string');
        }
      }
    }
  });

  it('has no empty strings anywhere in the structured help or its labels', () => {
    for (const locale of Object.keys(LOCALES) as Array<keyof typeof LOCALES>) {
      for (const label of LABEL_KEYS) {
        expect(labelsOf(locale)[label].trim().length, `${locale} ${label}`).toBeGreaterThan(0);
      }
      for (const id of IDS) {
        const c = contentOf(locale, id);
        for (const field of ['aboutLabel', 'title', 'purpose', 'whenToUse', 'goodToKnow']) {
          expect(str(c, field).trim().length, `${locale} ${id}.${field}`).toBeGreaterThan(0);
        }
        for (const option of c.options ?? []) {
          expect(option.label.trim().length, `${locale} ${id} option label`).toBeGreaterThan(0);
          expect(option.meaning.trim().length, `${locale} ${id} option meaning`).toBeGreaterThan(0);
        }
      }
    }
  });

  it('ar-SA help and labels contain Arabic script in every string', () => {
    for (const label of LABEL_KEYS) {
      expect(ARABIC.test(labelsOf('ar-SA')[label]), `ar-SA ${label}`).toBe(true);
    }
    for (const id of IDS) {
      const c = contentOf('ar-SA', id);
      for (const field of ['aboutLabel', 'title', 'purpose', 'whenToUse', 'goodToKnow']) {
        expect(ARABIC.test(str(c, field)), `ar-SA ${id}.${field}`).toBe(true);
      }
      for (const option of c.options ?? []) {
        expect(ARABIC.test(option.label), `ar-SA ${id} option label`).toBe(true);
        expect(ARABIC.test(option.meaning), `ar-SA ${id} option meaning`).toBe(true);
      }
    }
  });
});
