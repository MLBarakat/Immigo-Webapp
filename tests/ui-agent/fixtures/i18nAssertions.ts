import fs from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';

const LOCALES_DIR = path.resolve(process.cwd(), 'src/i18n/locales');

export type Catalog = Record<string, unknown>;

export function loadCatalog(locale: string, namespace: string): Catalog {
  return JSON.parse(fs.readFileSync(path.join(LOCALES_DIR, locale, `${namespace}.json`), 'utf8')) as Catalog;
}

/** Looks up a dotted key in a locale's namespace, as i18next would. */
export function catalogText(locale: string, namespace: string, key: string): string {
  let node: unknown = loadCatalog(locale, namespace);
  for (const part of key.split('.')) {
    if (typeof node !== 'object' || node === null) throw new Error(`Missing ${namespace}:${key} in ${locale}`);
    node = (node as Record<string, unknown>)[part];
  }
  if (typeof node !== 'string') throw new Error(`${namespace}:${key} in ${locale} is not a string`);
  return node;
}

/** Top-level key roots across every namespace; a visible token like `workspace.right.begin` is a leaked key. */
export function keyRoots(): string[] {
  const roots = new Set<string>();
  for (const ns of ['common', 'conversation', 'settings', 'account']) {
    for (const root of Object.keys(loadCatalog('en-US', ns))) roots.add(root);
  }
  return [...roots];
}

/** Visible text and visible attribute text (aria-label, placeholder, title) on the page. */
export async function visibleStrings(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const visible = (el: Element): boolean => {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      const rect = (el as HTMLElement).getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
    for (let node = walker.currentNode as Element | null; node; node = walker.nextNode() as Element | null) {
      if (!node || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(node.tagName) || !visible(node)) continue;
      for (const child of Array.from(node.childNodes)) {
        if (child.nodeType === Node.TEXT_NODE) {
          const text = child.textContent?.trim();
          if (text) out.push(text);
        }
      }
      for (const attr of ['aria-label', 'placeholder', 'title', 'alt']) {
        const value = node.getAttribute(attr)?.trim();
        if (value) out.push(value);
      }
    }
    return out;
  });
}

const PLACEHOLDER = /\{\{[^}]*\}\}|\[object Object\]|\bundefined\b|\bNaN\b/;

/** Returns the strings that look like untranslated keys, unfilled placeholders or JS leakage. */
export function findLeaks(strings: string[], roots: string[]): string[] {
  const rootPattern = new RegExp(`(^|[\\s"'(])(?:${roots.join('|')})(?:\\.[A-Za-z0-9_]+)+`);
  return strings.filter((text) => PLACEHOLDER.test(text) || rootPattern.test(text));
}
