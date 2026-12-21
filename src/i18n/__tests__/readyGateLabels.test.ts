import { describe, expect, it } from 'vitest';
import enUS from '../locales/en-US/conversation.json';
import esES from '../locales/es-ES/conversation.json';
import frFR from '../locales/fr-FR/conversation.json';
import arSA from '../locales/ar-SA/conversation.json';

// The Ready gate looks these up as workspace.center.*; a key placed anywhere
// else renders as the raw key in the chat.
describe('Ready gate Speak/Type labels', () => {
  it.each([
    ['en-US', enUS, 'Speak', 'Type'],
    ['es-ES', esES, 'Hablar', 'Escribir'],
    ['fr-FR', frFR, 'Parler', 'Écrire'],
    ['ar-SA', arSA, 'تحدّث', 'اكتب'],
  ] as const)('%s resolves under workspace.center', (_locale, catalog, speak, type) => {
    const center = catalog.workspace.center as unknown as Record<string, string>;
    expect(center.readySpeak).toBe(speak);
    expect(center.readyType).toBe(type);
    expect(center.readySpeakAria).toBeTruthy();
    expect(center.readyTypeAria).toBeTruthy();
  });
});
