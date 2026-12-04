import { renderHook, act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '../../i18n';
import { useDirection } from '../useDirection';

beforeEach(async () => {
  await i18n.changeLanguage('en-US');
});

afterEach(async () => {
  await i18n.changeLanguage('en-US');
  vi.restoreAllMocks();
});

describe('useDirection', () => {
  it('returns ltr for en-US, es-ES, and fr-FR', async () => {
    for (const lng of ['en-US', 'es-ES', 'fr-FR']) {
      await act(async () => {
        await i18n.changeLanguage(lng);
      });
      const { result } = renderHook(() => useDirection());
      expect(result.current).toBe('ltr');
    }
  });

  it('returns rtl only for ar-SA', async () => {
    await act(async () => {
      await i18n.changeLanguage('ar-SA');
    });
    const { result } = renderHook(() => useDirection());
    expect(result.current).toBe('rtl');
  });
});
