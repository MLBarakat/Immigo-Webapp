import { logger } from '../logger';

interface ServiceWorkerNavigator {
  readonly serviceWorker?: {
    register(scriptURL: string, options?: { scope?: string }): Promise<unknown>;
  };
}

interface RegistrationOptions {
  /** Defaults to the Vite production flag; explicit for non-browser callers and tests. */
  readonly enabled?: boolean;
  readonly navigatorRef?: ServiceWorkerNavigator;
}

/**
 * Registers the root-scoped app-shell service worker. Development builds never
 * register it so local HMR and unmocked API traffic are unaffected.
 */
export function registerServiceWorker(options: RegistrationOptions = {}): void {
  const enabled = options.enabled ?? import.meta.env.PROD;
  const browserNavigator = options.navigatorRef
    ?? (typeof navigator === 'undefined' ? undefined : navigator);

  if (!enabled || !browserNavigator?.serviceWorker) return;

  browserNavigator.serviceWorker.register('/sw.js', { scope: '/' }).catch((error: unknown) => {
    logger.warn('Service worker registration failed', {
      component: 'pwa',
      errorDetail: error,
    });
  });
}
