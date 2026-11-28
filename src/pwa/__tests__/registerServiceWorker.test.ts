import { beforeEach, describe, expect, it, vi } from 'vitest';
import { logger } from '../../logger';
import { registerServiceWorker } from '../registerServiceWorker';

describe('registerServiceWorker', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('registers the root-scoped service worker in production', () => {
    const register = vi.fn(() => Promise.resolve({}));

    registerServiceWorker({ enabled: true, navigatorRef: { serviceWorker: { register } } });

    expect(register).toHaveBeenCalledWith('/sw.js', { scope: '/' });
  });

  it('does not register outside production builds', () => {
    const register = vi.fn(() => Promise.resolve({}));

    registerServiceWorker({ enabled: false, navigatorRef: { serviceWorker: { register } } });

    expect(register).not.toHaveBeenCalled();
  });

  it('does nothing when the browser has no service worker support', () => {
    expect(() => registerServiceWorker({ enabled: true, navigatorRef: {} })).not.toThrow();
  });

  it('logs a registration failure without throwing', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const register = vi.fn(() => Promise.reject(new Error('blocked')));

    registerServiceWorker({ enabled: true, navigatorRef: { serviceWorker: { register } } });
    await Promise.resolve();

    expect(warn).toHaveBeenCalled();
  });
});
