import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach } from 'vitest';
import { ChatInput } from '../ChatInput';

afterEach(() => cleanup());

describe('A2 viewport and mobile input contract', () => {
  it('keeps zoom available and fits the device safe area', () => {
    const html = readFileSync('index.html', 'utf8');
    const css = readFileSync('src/index.css', 'utf8');

    expect(html).toMatch(/name="viewport"[^>]*content="width=device-width, initial-scale=1\.0, viewport-fit=cover"/);
    expect(html).not.toMatch(/maximum-scale|user-scalable\s*=/i);
    expect(css).toMatch(/#root\s*\{[^}]*height:\s*100vh;[^}]*height:\s*100dvh;/s);
    expect(css).toContain('@media (max-width: 639px)');
    expect(css).toContain('font-size: max(16px, 1rem) !important');
    expect(readFileSync('src/components/CenterPanel.tsx', 'utf8')).toContain('pb-[env(safe-area-inset-bottom)]');
  });

  it('uses the mobile-safe responsive classes and the active text direction', () => {
    render(<ChatInput onSendMessage={() => undefined} disabled={false} />);

    const input = screen.getByRole('textbox');
    const classes = input.className.split(/\s+/);
    const mobileFontIndex = classes.indexOf('text-base');
    const desktopFontIndex = classes.indexOf('sm:text-sm');
    expect(mobileFontIndex).toBeGreaterThanOrEqual(0);
    expect(desktopFontIndex).toBeGreaterThan(mobileFontIndex);
    expect(input.getAttribute('dir')).toMatch(/^(ltr|rtl)$/);
  });

  it('lays out the composer with logical inline properties', () => {
    const centerPanel = readFileSync('src/components/CenterPanel.tsx', 'utf8');

    expect(centerPanel).toContain('pe-[112px]');
    expect(centerPanel).toContain('end-1.5');
    expect(centerPanel).not.toContain('pr-[112px]');
    expect(centerPanel).not.toContain('right-1.5');
  });

  it('defines the shared panel, island, card, modal, popover, and toast layers', () => {
    const config = readFileSync('tailwind.config.js', 'utf8');
    for (const [token, value] of Object.entries({
      panelHeader: '10', island: '30', card: '40', popover: '55', modal: '60', toast: '70',
    })) {
      expect(config).toMatch(new RegExp(`${token}:\\s*'${value}'`));
    }
    const centerPanel = readFileSync('src/components/CenterPanel.tsx', 'utf8');
    expect(centerPanel).toContain('z-island');
    const cardStage = readFileSync('src/components/cards/CardStage.tsx', 'utf8');
    expect(cardStage).toContain('z-card');
  });
});
