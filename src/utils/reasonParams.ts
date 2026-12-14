/**
 * Copy of reason params that i18next can interpolate without tripping over
 * objects or non-finite numbers. Shared by the chips and the one-line reason.
 */
export function safeReasonParams(
  params: Record<string, unknown>,
): Record<string, string | number> {
  const safeParams: Record<string, string | number> = {};
  Object.entries(params).forEach(([key, value]) => {
    if (typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value))) {
      safeParams[key] = value;
    }
  });
  return safeParams;
}
