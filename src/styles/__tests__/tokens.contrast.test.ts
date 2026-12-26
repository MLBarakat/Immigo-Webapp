import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

interface TokenFile {
  colors: Record<string, { light: string; dark: string }>;
  contrastPairs: Array<{ foreground: string; background: string; min: number }>;
}

const tokens = JSON.parse(
  readFileSync(resolve(process.cwd(), 'src/styles/tokens.json'), 'utf8'),
) as TokenFile;

function channel(value: number): number {
  const s = value / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(foreground: string, background: string): number {
  const a = luminance(foreground);
  const b = luminance(background);
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('design token contrast pairs (WCAG 2.2 AA)', () => {
  it('declares at least one contrast pair', () => {
    expect(tokens.contrastPairs.length).toBeGreaterThan(0);
  });

  for (const pair of tokens.contrastPairs) {
    for (const theme of ['light', 'dark'] as const) {
      it(`${pair.foreground} on ${pair.background} (${theme}) >= ${pair.min}`, () => {
        const fg = tokens.colors[pair.foreground]?.[theme];
        const bg = tokens.colors[pair.background]?.[theme];
        expect(fg, `missing color ${pair.foreground} (${theme})`).toBeDefined();
        expect(bg, `missing color ${pair.background} (${theme})`).toBeDefined();
        const ratio = contrast(fg!, bg!);
        expect(ratio, `${pair.foreground} on ${pair.background} ${theme} is ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(pair.min);
      });
    }
  }
});
