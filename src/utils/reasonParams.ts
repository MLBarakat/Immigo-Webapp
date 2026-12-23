import { localizeFocusCategory } from './focusCategoryLabels';

/**
 * Copy of reason params that i18next can interpolate without tripping over
 * objects or non-finite numbers. A list of category ids becomes a readable,
 * comma-separated list of names. Shared by the chips and the one-line reason.
 */
export function safeReasonParams(
  params: Record<string, unknown>,
): Record<string, string | number> {
  const safeParams: Record<string, string | number> = {};
  Object.entries(params).forEach(([key, value]) => {
    if (Array.isArray(value)) {
      const names = value
        .filter((item): item is string => typeof item === 'string')
        .map((id) => localizeFocusCategory(id));
      if (names.length > 0) safeParams[key] = names.join(', ');
      return;
    }
    if (typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value))) {
      safeParams[key] = value;
    }
  });
  return safeParams;
}
