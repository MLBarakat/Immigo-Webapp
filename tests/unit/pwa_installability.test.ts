import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();

interface ManifestIcon {
  readonly src: string;
  readonly sizes: string;
  readonly type: string;
  readonly purpose?: string;
}

interface WebManifest {
  readonly id?: string;
  readonly name: string;
  readonly short_name: string;
  readonly description: string;
  readonly start_url: string;
  readonly scope: string;
  readonly display: string;
  readonly background_color: string;
  readonly theme_color: string;
  readonly icons: readonly ManifestIcon[];
}

const readManifest = (): WebManifest =>
  JSON.parse(readFileSync(resolve(root, 'public/manifest.webmanifest'), 'utf8')) as WebManifest;

const readIndex = (): string => readFileSync(resolve(root, 'index.html'), 'utf8');

const isPng = (relativePath: string): boolean =>
  readFileSync(resolve(root, relativePath)).subarray(0, 8).toString('hex') === '89504e470d0a1a0a';

describe('installable home-screen app metadata', () => {
  it('declares a standalone ImmiGO app in the web manifest', () => {
    const manifest = readManifest();

    expect(manifest.name).toBe('ImmiGO');
    expect(manifest.short_name).toBe('ImmiGO');
    expect(manifest.start_url).toBe('/');
    expect(manifest.scope).toBe('/');
    expect(manifest.display).toBe('standalone');
    expect(manifest.theme_color).toBe('#0A1128');
    expect(manifest.description.length).toBeGreaterThan(20);
  });

  it('ships installable brand icons from the existing logo', () => {
    const manifest = readManifest();
    const sizes = manifest.icons.map((icon) => icon.sizes);

    expect(sizes).toContain('192x192');
    expect(sizes).toContain('512x512');
    expect(manifest.icons.some((icon) => icon.purpose === 'maskable')).toBe(true);

    for (const icon of manifest.icons) {
      const relativePath = `public/${icon.src.replace(/^\//, '')}`;
      expect(icon.type).toBe('image/png');
      expect(existsSync(resolve(root, relativePath))).toBe(true);
      expect(isPng(relativePath)).toBe(true);
    }

    expect(isPng('public/icons/apple-touch-icon.png')).toBe(true);
  });

  it('links the manifest and iOS standalone metadata from index.html', () => {
    const html = readIndex();

    expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest" />');
    expect(html).toContain('<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />');
    expect(html).toContain('<meta name="mobile-web-app-capable" content="yes" />');
    expect(html).toContain('<meta name="apple-mobile-web-app-capable" content="yes" />');
    expect(html).toContain('<meta name="apple-mobile-web-app-title" content="ImmiGO" />');
    expect(html).toContain('<meta name="theme-color" content="#0A1128" />');
  });

  it('preserves the existing title, description, and security headers', () => {
    const html = readIndex();

    expect(html).toContain('<title>ImmiGO</title>');
    expect(html).toContain('Content-Security-Policy');
    expect(html).toContain('worker-src \'self\' blob:');
    expect(html).toContain('Cross-Origin-Opener-Policy');
    expect(html).toContain('Cross-Origin-Embedder-Policy');
    expect(html).toContain('name="description"');
  });
});
