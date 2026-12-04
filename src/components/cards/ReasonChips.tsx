import { useTranslation } from 'react-i18next';

interface ReasonChipProps {
  code: string;
  params: Record<string, unknown>;
}

function safeReasonParams(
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

export function ReasonChip({ code, params }: ReasonChipProps): JSX.Element | null {
  const { t, i18n } = useTranslation('conversation');
  const key = `recommendation.reason.${code}`;
  if (!i18n.exists(key, { ns: 'conversation' })) return null;

  return (
    <button
      type="button"
      role="button"
      aria-label={t(key, safeReasonParams(params))}
      className="inline-flex items-center gap-1.5 rounded-md border border-immigo-gray-200 bg-star-white px-3 py-1.5 text-xs text-immigo-gray-600 hover:bg-immigo-gray-100 focus:outline-none focus:ring-2 focus:ring-art-blue-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700 disabled:opacity-60"
      disabled
    >
      {t(key, safeReasonParams(params))}
    </button>
  );
}

export function ReasonChips({
  reasons,
}: {
  reasons: readonly { code: string; params: Record<string, unknown> }[];
}): JSX.Element {
  return (
    <div className="flex flex-wrap gap-1.5 mt-2">
      {reasons.map((reason, index) => (
        <ReasonChip key={`${reason.code}-${index}`} code={reason.code} params={reason.params} />
      ))}
    </div>
  );
}
