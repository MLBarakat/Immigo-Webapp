import { useDirection } from '../../hooks/useDirection';

export interface BankProgressBarProps {
  correct: number;
  partial: number;
  incorrect: number;
  ungraded: number;
  bankTotal: number | null;
  labels: { correct: string; partial: string; incorrect: string; ungraded: string; graded: string; attempts: string; unavailable: string };
  attempts: number;
  capped: boolean;
  cappedLabel: string;
}

export function BankProgressBar({
  correct, partial, incorrect, ungraded, bankTotal, labels, attempts, capped, cappedLabel,
}: BankProgressBarProps): JSX.Element {
  const direction = useDirection();
  const graded = correct + partial + incorrect;
  const legend = bankTotal === null
    ? `${correct} ${labels.correct} · ${partial} ${labels.partial} · ${incorrect} ${labels.incorrect}`
    : `${correct} ${labels.correct} · ${partial} ${labels.partial} · ${incorrect} ${labels.incorrect} · ${graded} / ${bankTotal} ${labels.graded}`;
  const ariaLabel = `${legend} · ${attempts} ${labels.attempts}`;
  const segments = [
    { key: 'correct', count: correct, color: 'bg-emerald-600' },
    { key: 'partial', count: partial, color: 'bg-amber-500' },
    { key: 'incorrect', count: incorrect, color: 'bg-art-red-600' },
    { key: 'ungraded', count: ungraded, color: 'bg-immigo-gray-200 dark:bg-gray-600' },
  ];

  return (
    <div dir={direction}>
      <div
        role="img"
        aria-label={ariaLabel}
        className="flex h-2.5 w-full overflow-hidden rounded-full bg-immigo-gray-200 dark:bg-gray-600"
      >
        {bankTotal !== null && segments.map((segment) => segment.count > 0 && (
          <span
            key={segment.key}
            className={`h-full ${segment.color}`}
            style={{ width: `${(segment.count / bankTotal) * 100}%`, minWidth: 2 }}
          />
        ))}
      </div>
      <p className="mt-1 text-[10px] leading-relaxed text-immigo-gray-600 dark:text-gray-300">{legend}</p>
      <p className="text-[10px] text-immigo-gray-500 dark:text-gray-400">
        {attempts} {labels.attempts}{capped ? ` · ${cappedLabel}` : ''}
        {bankTotal === null ? ` · ${labels.unavailable}` : ''}
      </p>
    </div>
  );
}
