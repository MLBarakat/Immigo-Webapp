import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerHelpPopover } from '../helpPopoverRegistry';

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(() => {
  document.body.innerHTML = '';
});

describe('help popover closes when a modal opens (§3.2 close rules)', () => {
  it('a modal dialog added to the page closes registered popovers', async () => {
    const close = vi.fn();
    const unregister = registerHelpPopover(close);
    const modal = document.createElement('div');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    document.body.appendChild(modal);
    await tick();
    expect(close).toHaveBeenCalled();
    unregister();
  });

  it('a help sheet (data-help-popover) is not treated as a blocking modal', async () => {
    const close = vi.fn();
    const unregister = registerHelpPopover(close);
    const sheet = document.createElement('div');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('data-help-popover', '');
    document.body.appendChild(sheet);
    await tick();
    expect(close).not.toHaveBeenCalled();
    unregister();
  });
});
