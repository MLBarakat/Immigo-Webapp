import { describe, expect, it } from 'vitest';

import { FSI, PDI, firstStrongDirection, isolateBidi } from '../bidi';

/**
 * Representative mixed Arabic/Latin corpus for UI-DIR-01 (plan §8.3).
 * These cases pin the first-strong rule behind `dir="auto"` and the isolate
 * wrapper used when text is assembled outside JSX.
 */
describe('bidi helpers', () => {
  it('resolves pure Arabic and Arabic-first mixed strings to rtl', () => {
    expect(firstStrongDirection('ما هو دور الكونغرس؟')).toBe('rtl');
    expect(firstStrongDirection('هل تعرف ما هو USCIS؟')).toBe('rtl');
    expect(firstStrongDirection('رقم النموذج N-400 جاهز')).toBe('rtl');
    expect(firstStrongDirection('  \u200fمرحبا')).toBe('rtl');
  });

  it('resolves Latin-first mixed strings to ltr', () => {
    expect(firstStrongDirection('USCIS Form N-400')).toBe('ltr');
    expect(firstStrongDirection('The capital is القاهرة.')).toBe('ltr');
    expect(firstStrongDirection('Email us at support@immigo.app')).toBe('ltr');
    expect(firstStrongDirection('Café résumé')).toBe('ltr');
  });

  it('skips digits, punctuation, marks and symbols until the first strong letter', () => {
    expect(firstStrongDirection('٢٠٢٦ USCIS')).toBe('ltr');
    expect(firstStrongDirection('123 ما هو')).toBe('rtl');
    expect(firstStrongDirection('— 2026 —')).toBeNull();
    expect(firstStrongDirection('N-400')).toBe('ltr');
  });

  it('returns null for empty or neutral-only strings', () => {
    expect(firstStrongDirection('')).toBeNull();
    expect(firstStrongDirection('   ')).toBeNull();
    expect(firstStrongDirection('123456')).toBeNull();
    expect(firstStrongDirection('؟، ١٢٣')).toBeNull();
    expect(firstStrongDirection('🙂 #42')).toBeNull();
  });

  it('wraps mixed content in Unicode isolates without changing its text', () => {
    const mixed = 'هل تعرف ما هو USCIS والنموذج N-400؟';
    const isolated = isolateBidi(mixed);
    expect(isolated).toBe(`${FSI}${mixed}${PDI}`);
    expect(isolated.startsWith(FSI)).toBe(true);
    expect(isolated.endsWith(PDI)).toBe(true);
    expect(isolated.slice(1, -1)).toBe(mixed);
    expect([...isolated][0]).toBe('\u2068');
    expect([...isolated].at(-1)).toBe('\u2069');
  });

  it('uses the isolate for plain-text values that start with weak characters', () => {
    // Emails/IDs can start with digits or punctuation, so the caller wraps the
    // value explicitly instead of letting it reorder adjacent Arabic copy.
    const email = isolateBidi('support@immigo.app');
    const receipt = `تم الإرسال إلى ${email}`;
    expect(receipt).toContain(`${FSI}support@immigo.app${PDI}`);
    expect(firstStrongDirection(email)).toBe('ltr');
  });
});
