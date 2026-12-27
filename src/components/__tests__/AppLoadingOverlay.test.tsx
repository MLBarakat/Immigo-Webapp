import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import AppLoadingOverlay from '../AppLoadingOverlay';

afterEach(cleanup);

describe('AppLoadingOverlay', () => {
  it('renders nothing when not loading', () => {
    const { container } = render(<AppLoadingOverlay isLoading={false} />);
    expect(container.firstChild).toBeNull();
  });

  it('exposes status and busy semantics while loading', () => {
    render(<AppLoadingOverlay isLoading />);

    const status = screen.getByRole('status');
    expect(status.getAttribute('aria-busy')).toBe('true');
    expect(status.getAttribute('aria-live')).toBe('polite');
    expect(status.textContent).toBeTruthy();
  });
});
