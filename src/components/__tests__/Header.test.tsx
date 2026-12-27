import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Header } from '../Header';
import type { DisplayUser } from '../../types/user';

const displayUser = { name: 'Test User', email: 'test@example.com', initials: 'TU' } as unknown as DisplayUser;

function renderHeader(extra: Partial<React.ComponentProps<typeof Header>> = {}) {
  const props: React.ComponentProps<typeof Header> = {
    displayUser,
    userSettings: { font_size: 'default' },
    onOpenAppSettings: vi.fn(),
    onOpenAccountSettings: vi.fn(),
    onSignOut: vi.fn(),
    onToggleMobileMenu: vi.fn(),
    onSettingChange: vi.fn(),
    currentLanguageCode: 'en-US',
    onLanguageChange: vi.fn(),
    ...extra,
  };
  const { container } = render(<Header {...props} />);
  // The desktop actions live in the header's own <nav>; the mobile cluster has
  // its own bell and the selectors render their own navigation landmarks.
  const nav = container.querySelector('header > nav') as HTMLElement;
  return { props, nav: within(nav), container };
}

describe('Header desktop actions', () => {
  it('opens notifications, help and invite from their own buttons', () => {
    const onOpenNotifications = vi.fn();
    const onOpenHelpSupport = vi.fn();
    const onOpenInviteFriends = vi.fn();
    const { nav } = renderHeader({ onOpenNotifications, onOpenHelpSupport, onOpenInviteFriends, notificationCount: 3 });

    fireEvent.click(nav.getByRole('button', { name: /open notifications/i }));
    fireEvent.click(nav.getByRole('button', { name: /help/i }));
    fireEvent.click(nav.getByRole('button', { name: /invite/i }));

    expect(onOpenNotifications).toHaveBeenCalledOnce();
    expect(onOpenHelpSupport).toHaveBeenCalledOnce();
    expect(onOpenInviteFriends).toHaveBeenCalledOnce();
  });

  it('shows the unread count, capping it at 9+, and hides the badge at zero', () => {
    const { nav } = renderHeader({ onOpenNotifications: vi.fn(), notificationCount: 12 });
    expect(nav.getByText('9+')).toBeTruthy();
  });

  it('omits the optional buttons when no handler is provided', () => {
    const { nav } = renderHeader();
    expect(nav.queryByRole('button', { name: /open notifications/i })).toBeNull();
    expect(nav.queryByRole('button', { name: /help/i })).toBeNull();
    expect(nav.queryByRole('button', { name: /invite/i })).toBeNull();
  });

  it('renders no badge when there is nothing unread', () => {
    const { nav } = renderHeader({ onOpenNotifications: vi.fn(), notificationCount: 0 });
    const bell = nav.getByRole('button', { name: /open notifications/i });
    expect(bell.querySelector('span')).toBeNull();
  });

  it('gives every header icon button and the account avatar a 44 px target', () => {
    const { container } = renderHeader({
      onOpenNotifications: vi.fn(),
      onOpenHelpSupport: vi.fn(),
      onOpenInviteFriends: vi.fn(),
    });
    const headerButtons = Array.from(
      container.querySelectorAll('header > nav > button, header > div > button'),
    );
    expect(headerButtons).toHaveLength(8);
    for (const button of headerButtons) {
      const classes = button.className.split(/\s+/);
      const has44Target =
        (classes.includes('min-h-11') && classes.includes('min-w-11')) ||
        (classes.includes('h-11') && classes.includes('w-11'));
      expect(
        has44Target,
        `${button.getAttribute('aria-label')} should be 44 px: ${button.className}`,
      ).toBe(true);
    }
  });
});
