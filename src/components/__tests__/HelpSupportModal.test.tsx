import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HelpSupportModal } from '../HelpSupportModal';

const submitFeedback = vi.hoisted(() => vi.fn());

vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1', email: 'learner@example.com' } }) }));
vi.mock('../../services/feedbackService', () => ({ submitFeedback }));
vi.mock('../../analytics', () => ({ analytics: { track: vi.fn() } }));

afterEach(() => {
  cleanup();
  submitFeedback.mockReset();
});

describe('HelpSupportModal feedback form', () => {
  it('shows the app message for an invalid email instead of leaving it to the browser, and sends nothing', () => {
    render(<HelpSupportModal isOpen onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/your message/i), { target: { value: 'This message is long enough.' } });
    fireEvent.change(screen.getByLabelText(/your email/i), { target: { value: 'not-an-email' } });
    fireEvent.click(screen.getByRole('button', { name: /^send feedback$/i }));

    expect(screen.getByRole('alert').textContent).toMatch(/valid email address/i);
    expect(submitFeedback).not.toHaveBeenCalled();
  });
});
