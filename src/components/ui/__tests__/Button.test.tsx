import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Button, type ButtonVariant } from '../Button';

afterEach(() => cleanup());

const VARIANT_CLASSES: ReadonlyArray<{ variant: ButtonVariant; classes: string[] }> = [
  {
    variant: 'primary',
    classes: ['bg-art-blue-600', 'text-star-white', 'hover:bg-art-blue-700', 'border-transparent'],
  },
  {
    variant: 'secondary',
    classes: [
      'bg-surface-raised',
      'text-art-blue-700',
      'border-art-blue-200',
      'hover:bg-art-blue-50',
      'dark:text-art-blue-200',
      'dark:border-art-blue-700',
      'dark:hover:bg-gray-700',
    ],
  },
  {
    variant: 'tertiary',
    classes: [
      'bg-surface-subtle',
      'text-immigo-gray-700',
      'border-immigo-gray-200',
      'hover:bg-immigo-gray-200',
      'dark:text-gray-100',
      'dark:border-gray-600',
      'dark:hover:bg-gray-600',
    ],
  },
  {
    variant: 'destructive',
    classes: ['bg-status-review', 'text-star-white', 'hover:opacity-90', 'border-transparent'],
  },
];

describe('Button primitive', () => {
  it('renders a native button with the required type, name and click handler', () => {
    const onClick = vi.fn();
    render(
      <Button type="button" variant="primary" aria-label="Save changes" onClick={onClick}>
        Save
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Save changes' });
    expect(button.tagName).toBe('BUTTON');
    expect(button.getAttribute('type')).toBe('button');
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('passes submit and reset types through to the native button', () => {
    const { rerender } = render(
      <Button type="submit" variant="primary">
        Submit
      </Button>,
    );
    expect(screen.getByRole('button', { name: 'Submit' }).getAttribute('type')).toBe('submit');

    rerender(
      <Button type="reset" variant="secondary">
        Reset
      </Button>,
    );
    expect(screen.getByRole('button', { name: 'Reset' }).getAttribute('type')).toBe('reset');
  });

  it.each(VARIANT_CLASSES)('applies the $variant variant classes', ({ variant, classes }) => {
    render(
      <Button type="button" variant={variant}>
        {variant}
      </Button>,
    );

    const button = screen.getByRole('button', { name: variant });
    for (const className of classes) {
      expect(button.className, `${variant} has ${className}`).toContain(className);
    }
  });

  it('uses the card-action recipe as the default md size', () => {
    render(
      <Button type="button" variant="tertiary">
        Default size
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Default size' });
    for (const className of [
      'flex',
      'min-h-11',
      'items-center',
      'justify-center',
      'gap-1.5',
      'rounded-xl',
      'border',
      'px-2.5',
      'py-2',
      'text-center',
      'text-[13px]',
      'font-bold',
      'leading-tight',
      'whitespace-normal',
      'break-words',
      'focus:outline-none',
      'focus-visible:ring-2',
      'focus-visible:ring-art-blue-500',
      'disabled:cursor-not-allowed',
      'disabled:opacity-60',
    ]) {
      expect(button.className, `md has ${className}`).toContain(className);
    }
  });

  it('supports the roomier lg size while keeping a 44 px minimum target', () => {
    render(
      <Button type="button" size="lg" variant="primary">
        Large
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Large' });
    expect(button.className).toContain('min-h-11');
    expect(button.className).toContain('px-4');
    expect(button.className).toContain('py-3');
    expect(button.className).toContain('text-sm');
    expect(button.className).not.toContain('px-2.5');
    expect(button.className).not.toContain('text-[13px]');
  });

  it('disables and marks busy buttons, shows a decorative spinner and never fires clicks', () => {
    const onClick = vi.fn();
    render(
      <Button type="button" busy onClick={onClick}>
        Saving
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Saving' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-busy')).toBe('true');
    const spinner = button.querySelector('[aria-hidden="true"]');
    expect(spinner?.className).toContain('motion-safe:animate-spin');
    expect(spinner?.className).toContain('rounded-full');
    expect(spinner?.className).toContain('border-current');
    expect(spinner?.className).toContain('border-e-transparent');
    expect(spinner?.className).not.toContain('border-r-transparent');
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('disables disabled buttons without a busy spinner or aria-busy', () => {
    const onClick = vi.fn();
    render(
      <Button type="button" disabled onClick={onClick}>
        Disabled
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Disabled' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-busy')).toBeNull();
    expect(button.querySelector('[aria-hidden="true"]')).toBeNull();
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('forwards refs and extra button attributes while appending custom classes', () => {
    const ref = createRef<HTMLButtonElement>();
    render(
      <Button ref={ref} type="button" className="custom-class" title="Tooltip" data-testid="custom-button">
        Custom
      </Button>,
    );

    const button = screen.getByTestId('custom-button');
    expect(ref.current).toBe(button);
    expect(button.getAttribute('title')).toBe('Tooltip');
    expect(button.className).toContain('custom-class');
  });

  it('requires type at the type level', () => {
    // @ts-expect-error type is required by the Button contract
    const missingType = <Button>Missing type</Button>;
    expect(missingType).toBeDefined();
  });
});
