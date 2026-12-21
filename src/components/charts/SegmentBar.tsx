import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDirection } from '../../hooks/useDirection';

export interface SegmentDatum {
  key: string;
  label: string;
  count: number;
  /** Tailwind text-colour token (e.g. `text-status-strong`); fill uses currentColor. */
  colorClass: string;
}

export interface SegmentBarProps {
  segments: readonly SegmentDatum[];
  /** Denominator; defaults to the sum of counts. Zero renders no bar. */
  total?: number;
  ariaLabel: string;
  /** One-sentence takeaway for screen readers and print. */
  summary: string;
  /** Optional table view rendered behind "Show as table". */
  tableRows?: { headings: readonly string[]; rows: readonly (readonly string[])[] };
  legend?: boolean;
  testId?: string;
  className?: string;
}

const GAP = 2;
const HEIGHT = 14;
const RADIUS = 4;

/**
 * §4.3 SegmentBar — one horizontal stacked bar, hand-built SVG, no dependency.
 *
 * Marks: 4 px rounded data-ends, 2 px gaps. Colour never carries meaning alone:
 * the legend (when shown) always prints the label and count. Hover and keyboard
 * focus show a tooltip.
 */
export function SegmentBar({
  segments,
  total,
  ariaLabel,
  summary,
  tableRows,
  legend = true,
  testId = 'segment-bar',
  className = '',
}: SegmentBarProps): JSX.Element {
  const direction = useDirection();
  const { t } = useTranslation('conversation');
  const summaryId = useId();
  const [active, setActive] = useState<string | null>(null);
  const sum = segments.reduce((acc, segment) => acc + segment.count, 0);
  const denominator = total ?? sum;
  const visible = segments.filter((segment) => segment.count > 0);
  const activeSegment = visible.find((segment) => segment.key === active) ?? null;

  const width = 100;
  const gapTotal = Math.max(0, visible.length - 1) * GAP;
  const usable = Math.max(0, width - gapTotal);
  let cursor = 0;
  const rects = visible.map((segment, index) => {
    const segmentWidth = denominator > 0 ? (segment.count / denominator) * usable : 0;
    const x = direction === 'rtl'
      ? width - cursor - segmentWidth
      : cursor;
    cursor += segmentWidth + (index < visible.length - 1 ? GAP : 0);
    return { segment, x, width: Math.max(0, segmentWidth) };
  });

  return (
    <div className={`min-w-0 ${className}`} data-testid={testId} dir={direction}>
      <p id={summaryId} className="sr-only">{summary}</p>
      <div className="relative">
        <svg
          role="img"
          aria-label={ariaLabel}
          aria-describedby={summaryId}
          viewBox={`0 0 ${width} ${HEIGHT}`}
          preserveAspectRatio="none"
          className="h-3.5 w-full"
        >
          {denominator === 0 ? (
            <rect x={0} y={0} width={width} height={HEIGHT} rx={RADIUS} className="fill-immigo-gray-200 dark:fill-gray-700" />
          ) : (
            rects.map(({ segment, x, width: w }, index) => {
              const roundedLeft = direction === 'rtl' ? index === rects.length - 1 : index === 0;
              const roundedRight = direction === 'rtl' ? index === 0 : index === rects.length - 1;
              return (
                <rect
                  key={segment.key}
                  x={x}
                  y={0}
                  width={w}
                  height={HEIGHT}
                  rx={roundedLeft || roundedRight ? RADIUS : 0}
                  className={`${segment.colorClass} cursor-default focus:outline-none`}
                  fill="currentColor"
                  tabIndex={0}
                  data-testid={`segment-${segment.key}`}
                  onMouseEnter={() => setActive(segment.key)}
                  onMouseLeave={() => setActive(null)}
                  onFocus={() => setActive(segment.key)}
                  onBlur={() => setActive(null)}
                  aria-label={`${segment.label}: ${segment.count}`}
                />
              );
            })
          )}
        </svg>
        {activeSegment && (
          <span
            role="tooltip"
            className="pointer-events-none absolute bottom-full start-0 z-popover mb-1 rounded-md bg-deep-navy px-2 py-1 text-[11px] font-medium text-star-white shadow"
          >
            {activeSegment.label}: {activeSegment.count}
          </span>
        )}
      </div>
      {legend && visible.length > 0 && (
        <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[10.5px] text-immigo-gray-600 dark:text-gray-300">
          {visible.map((segment) => (
            <li key={segment.key} className="inline-flex items-center gap-1">
              <span aria-hidden="true" className={`inline-block h-2.5 w-2.5 rounded-sm bg-current ${segment.colorClass}`} />
              <span>{segment.count} {segment.label}</span>
            </li>
          ))}
        </ul>
      )}
      {tableRows && (
        <details className="mt-1 text-[11px]">
          <summary className="cursor-pointer text-art-blue-700 dark:text-art-blue-200">
            {t('workspace.charts.showAsTable')}
          </summary>
          <table className="mt-1 w-full border-collapse text-start">
            <thead>
              <tr>
                {tableRows.headings.map((heading) => (
                  <th key={heading} scope="col" className="border-b border-immigo-gray-200 px-1 py-0.5 text-start font-semibold dark:border-gray-700">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tableRows.rows.map((row) => (
                <tr key={row.join('|')}>
                  {row.map((cell, index) => (
                    <td key={`${index}-${cell}`} className="border-b border-immigo-gray-200 px-1 py-0.5 dark:border-gray-700">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </div>
  );
}

