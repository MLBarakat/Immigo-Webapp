import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * Plan §5.4 / Q7: Inter is self-hosted under public/fonts. No Google Fonts
 * request, no remote font allowance in the CSP, and the service worker caches
 * the font files.
 */

const root = resolve(__dirname, '../..');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');

describe('self-hosted Inter font (Q7)', () => {
  it('index.css has no remote font import and declares the local Inter faces', () => {
    const css = read('src/index.css');
    expect(css).not.toMatch(/fonts\.googleapis\.com|fonts\.gstatic\.com/);
    expect(css).toContain("url('/fonts/inter-latin.woff2')");
    expect(css).toContain("url('/fonts/inter-latin-ext.woff2')");
    for (const weight of ['400', '500', '700']) {
      expect(css).toContain(`font-weight: ${weight};`);
    }
  });

  it('CSP allows only self and data fonts', () => {
    const html = read('index.html');
    expect(html).not.toContain('fonts.googleapis.com');
    expect(html).not.toContain('fonts.gstatic.com');
    expect(html).toMatch(/style-src 'self' 'unsafe-inline';/);
    expect(html).toMatch(/font-src 'self' data:;/);
  });

  it('the font files exist and are non-empty woff2 files', () => {
    for (const file of ['public/fonts/inter-latin.woff2', 'public/fonts/inter-latin-ext.woff2']) {
      const absolute = resolve(root, file);
      expect(existsSync(absolute)).toBe(true);
      expect(statSync(absolute).size).toBeGreaterThan(10_000);
      expect(readFileSync(absolute).subarray(0, 4).toString('latin1')).toBe('wOF2');
    }
  });

  it('service worker caches /fonts/ assets', () => {
    expect(read('public/sw.js')).toContain("path.startsWith('/fonts/')");
  });
});
