import { useDirection } from '../../hooks/useDirection';

export interface MetricTileProps {
  label: string;
  valuePct: number | null;
  evidenceLabel: string;
  unavailableLabel: string;
  hint?: string;
}

export function MetricTile({ label, valuePct, evidenceLabel, unavailableLabel, hint }: MetricTileProps): JSX.Element {
  const direction = useDirection();

  return (
    <section dir={direction} aria-label={label} className="min-w-0 rounded-lg border border-immigo-gray-200 bg-star-white p-2.5 dark:border-gray-700 dark:bg-gray-800">
      <h3 className="text-xs font-semibold text-immigo-gray-600 dark:text-gray-300">{label}</h3>
      <p className="mt-1 text-lg font-bold leading-none text-deep-navy dark:text-gray-100">
        {valuePct === null ? unavailableLabel : `${valuePct}%`}
      </p>
      {evidenceLabel && (
        <p className="mt-1 text-[10px] text-immigo-gray-500 dark:text-gray-400">{evidenceLabel}</p>
      )}
      {hint && <p className="mt-1 text-[10px] text-immigo-gray-500 dark:text-gray-400">{hint}</p>}
    </section>
  );
}
