/**
 * Bidi helpers for mixed Arabic/Latin content (UI-DIR-01, plan §8.3 / E-06).
 *
 * These helpers are side-effect free. Adding them does not change any rendered
 * surface; the direction contract keeps the document root LTR and lets each
 * surface opt into RTL. Wiring these helpers into UI or plain-text output is a
 * separate, gated change.
 */

export type TextDirection = 'ltr' | 'rtl';

const LETTER = /\p{L}/u;
const RTL_LETTER = /[\p{Script=Arabic}\p{Script=Hebrew}]/u;

/**
 * Implements the `dir="auto"` first-strong-character rule: the first letter
 * decides, while digits, punctuation, symbols, marks and whitespace are
 * skipped. Returns null when there is no strong letter so callers can apply
 * the product fallback (the document default is `ltr`).
 */
export function firstStrongDirection(text: string): TextDirection | null {
  for (const char of text) {
    if (!LETTER.test(char)) continue;
    return RTL_LETTER.test(char) ? 'rtl' : 'ltr';
  }
  return null;
}

/** Unicode isolate controls: First Strong Isolate and Pop Directional Isolate. */
export const FSI = '\u2068';
export const PDI = '\u2069';

/**
 * Wraps mixed text in a Unicode isolate so embedded Latin, digits, emails or
 * IDs do not reorder surrounding Arabic text in plain-text output (exports,
 * notifications, accessible names). For inline DOM copy the contract prefers
 * `<bdi>`.
 */
export function isolateBidi(text: string): string {
  return `${FSI}${text}${PDI}`;
}
