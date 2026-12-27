import { forwardRef, type ButtonHTMLAttributes } from 'react';

/**
 * Phase 1B (plan N-01): the shared native button primitive.
 *
 * The recipe and busy spinner are the exact classes already used by
 * `CardActionGrid`, so migrating a consumer to `Button` does not change what
 * renders. `type` is required on purpose: a button inside a form must choose
 * submit/reset explicitly instead of relying on the HTML default.
 */

export type ButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'destructive';
export type ButtonSize = 'md' | 'lg';

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> {
  type: 'button' | 'submit' | 'reset';
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Busy buttons are disabled, expose `aria-busy` and show a decorative spinner. */
  busy?: boolean;
}

const BASE_CLASSES =
  'flex items-center justify-center rounded-xl border font-bold leading-tight whitespace-normal break-words focus:outline-none focus-visible:ring-2 focus-visible:ring-art-blue-500 disabled:cursor-not-allowed disabled:opacity-60';

const SIZE_CLASSES: Record<ButtonSize, string> = {
  md: 'min-h-11 gap-1.5 px-2.5 py-2 text-center text-[13px]',
  lg: 'min-h-11 gap-2 px-4 py-3 text-center text-sm',
};

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'bg-art-blue-600 text-star-white hover:bg-art-blue-700 border-transparent',
  secondary: 'bg-star-white text-art-blue-700 border-art-blue-200 hover:bg-art-blue-50 dark:bg-gray-800 dark:text-art-blue-200 dark:border-art-blue-700 dark:hover:bg-gray-700',
  tertiary: 'bg-immigo-gray-100 text-immigo-gray-700 border-immigo-gray-200 hover:bg-immigo-gray-200 dark:bg-gray-700 dark:text-gray-100 dark:border-gray-600 dark:hover:bg-gray-600',
  destructive: 'bg-status-review text-star-white hover:opacity-90 border-transparent',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    type,
    variant = 'primary',
    size = 'md',
    busy = false,
    disabled,
    className = '',
    children,
    ...rest
  },
  ref,
) {
  return (
    <button
      {...rest}
      ref={ref}
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={`${BASE_CLASSES} ${SIZE_CLASSES[size]} ${VARIANT_CLASSES[variant]} ${className}`.trim()}
    >
      {children}
      {busy && (
        <span
          aria-hidden="true"
          className="inline-block h-4 w-4 shrink-0 motion-safe:animate-spin rounded-full border-2 border-current border-r-transparent"
        />
      )}
    </button>
  );
});
