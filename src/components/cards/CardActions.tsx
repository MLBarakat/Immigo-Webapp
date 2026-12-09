interface CardActionProps {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  busy?: boolean;
}

interface CardActionsProps {
  primary?: CardActionProps;
  secondary?: CardActionProps;
  dismiss: CardActionProps;
  dir: 'ltr' | 'rtl';
}

export function CardActions({
  primary,
  secondary,
  dismiss,
  dir,
}: CardActionsProps): JSX.Element {
  const isRtl = dir === 'rtl';
  return (
    <div
      data-testid="card-actions"
      className={`sticky bottom-0 flex flex-col gap-2 bg-star-white pb-1 pt-2 dark:bg-gray-800 sm:flex-row sm:flex-nowrap sm:justify-between sm:items-end ${isRtl ? 'sm:flex-row-reverse' : ''}`}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        {primary && (
          <button
            type="button"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-art-blue-600 px-4 py-2 font-semibold text-white hover:bg-art-blue-700 focus:outline-none focus:ring-2 focus:ring-art-blue-500 disabled:opacity-60 sm:mr-2"
            disabled={primary.disabled || primary.busy}
            aria-busy={primary.busy}
            onClick={primary.onClick}
          >
            {primary.label}
            {primary.busy && (
              <span
                aria-hidden="true"
                className="inline-block h-4 w-4 motion-safe:animate-spin rounded-full border-2 border-current border-r-transparent"
              />
            )}
          </button>
        )}
        {secondary && (
          <button
            type="button"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-immigo-gray-300 px-4 py-2 font-semibold text-deep-navy hover:bg-immigo-gray-50 focus:outline-none focus:ring-2 focus:ring-art-blue-500 disabled:opacity-60 dark:border-gray-600 dark:text-gray-100 dark:hover:bg-gray-700 sm:mr-2"
            disabled={secondary.disabled || secondary.busy}
            aria-busy={secondary.busy}
            onClick={secondary.onClick}
          >
            {secondary.label}
          </button>
        )}
      </div>
      <button
        type="button"
        className="min-h-11 rounded-lg px-4 py-2 font-semibold text-immigo-gray-600 underline-offset-2 hover:underline focus:outline-none focus:ring-2 focus:ring-art-blue-500 disabled:opacity-60 dark:text-gray-300 sm:ml-2"
        disabled={dismiss.disabled || dismiss.busy}
        aria-busy={dismiss.busy}
        onClick={dismiss.onClick}
      >
        {dismiss.label}
      </button>
    </div>
  );
}
