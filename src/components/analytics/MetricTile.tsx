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
    <section dir={direction} aria-label={label} className="min-w-0 rounded-lg border border-border-subtle bg-surface-raised p-2.5">
      <h3 className="text-xs font-semibold text-text-secondary">{label}</h3>
      <p className="mt-1 text-lg font-bold leading-none text-deep-navy dark:text-gray-100">
        {valuePct === null ? unavailableLabel : `${valuePct}%`}
      </p>
      {evidenceLabel && (
        <p className="mt-1 text-[10px] text-text-muted">{evidenceLabel}</p>
      )}
      {hint && <p className="mt-1 text-[10px] text-text-muted">{hint}</p>}
    </section>
  );
}
