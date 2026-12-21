import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import enUS from '../locales/en-US/conversation.json';
import esES from '../locales/es-ES/conversation.json';
import frFR from '../locales/fr-FR/conversation.json';
import arSA from '../locales/ar-SA/conversation.json';

const catalogs = { 'en-US': enUS, 'es-ES': esES, 'fr-FR': frFR, 'ar-SA': arSA } as const;

function lookup(catalog: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>(
    (node, part) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined),
    catalog,
  );
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(entry => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return entry === '__tests__' ? [] : sourceFiles(full);
    return /\.tsx$/.test(entry) ? [full] : [];
  });
}

function collect(strings: unknown, into: string[] = []): string[] {
  if (typeof strings === 'string') into.push(strings);
  else if (strings && typeof strings === 'object') Object.values(strings).forEach(v => collect(v, into));
  return into;
}

describe('conversation catalog integrity', () => {
  // A literal t('workspace.…') key that is missing renders as the raw key on
  // screen (Speak/Type labels, report duration). Card and report components
  // must only reference keys that exist in every locale.
  const root = join(process.cwd(), 'src/components/cards');
  const used = new Map<string, string>();
  for (const file of sourceFiles(root)) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(/\bt\(\s*'((?:workspace|recommendation)\.[A-Za-z0-9_.]+)'/g)) {
      used.set(match[1], file);
    }
  }

  it.each(Object.keys(catalogs))('%s defines every literal key used by card components', locale => {
    const missing = [...used.keys()].filter(
      key => lookup(catalogs[locale as keyof typeof catalogs], key) === undefined,
    );
    expect(missing).toEqual([]);
  });

  it.each(Object.keys(catalogs))('%s never prints a raw sample size ("n = 12")', locale => {
    const offenders = collect(catalogs[locale as keyof typeof catalogs]).filter(value => /\bn\s*=\s*(\{\{|\d)/.test(value));
    expect(offenders).toEqual([]);
  });
});
