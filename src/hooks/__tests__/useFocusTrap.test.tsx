import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useFocusTrap } from '../useFocusTrap';

function Trap({ active, label }: { active: boolean; label: string }) {
  const ref = useFocusTrap(active);
  return (
    <div ref={ref} data-testid={label}>
      <button>{label}-first</button>
      <button>{label}-last</button>
    </div>
  );
}

const tab = (shift = false) => fireEvent.keyDown(document, { key: 'Tab', shiftKey: shift });
const byText = (text: string) => Array.from(document.querySelectorAll('button')).find(b => b.textContent === text) as HTMLElement;

afterEach(cleanup);

describe('useFocusTrap', () => {
  it('focuses the first control and wraps Tab and Shift+Tab inside the container', () => {
    render(<Trap active label="a" />);
    expect(document.activeElement).toBe(byText('a-first'));
    byText('a-last').focus();
    tab();
    expect(document.activeElement).toBe(byText('a-first'));
    tab(true);
    expect(document.activeElement).toBe(byText('a-last'));
  });

  it('lets only the topmost open trap handle Tab, and the lower trap resumes when it closes', () => {
    const { rerender } = render(<><Trap active label="low" /><Trap active={false} label="top" /></>);
    rerender(<><Trap active label="low" /><Trap active label="top" /></>);
    expect(document.activeElement).toBe(byText('top-first'));
    byText('top-last').focus();
    tab();
    expect(document.activeElement).toBe(byText('top-first'));

    rerender(<><Trap active label="low" /><Trap active={false} label="top" /></>);
    byText('low-last').focus();
    tab();
    expect(document.activeElement).toBe(byText('low-first'));
  });

  it('pulls focus back when something outside steals it while the trap is topmost', async () => {
    render(<><button>outside</button><Trap active label="a" /></>);
    byText('a-last').focus();
    byText('outside').focus();
    await waitFor(() => expect(document.activeElement).toBe(byText('a-first')));
  });

  it('keeps focus on the topmost trap when a lower modal control is focused', async () => {
    const { rerender } = render(<><Trap active label="low" /><Trap active={false} label="top" /></>);
    rerender(<><Trap active label="low" /><Trap active label="top" /></>);
    byText('low-first').focus();
    await waitFor(() => expect(document.activeElement).toBe(byText('top-first')));
  });

  it('does not undo a close handler that focuses its trigger and then deactivates the trap', async () => {
    const { rerender } = render(<><button>trigger</button><Trap active label="a" /></>);
    byText('trigger').focus();
    rerender(<><button>trigger</button><Trap active={false} label="a" /></>);
    await new Promise(r => setTimeout(r, 20));
    expect(document.activeElement).toBe(byText('trigger'));
  });
});

describe('useFocusTrap in browsers that do not focus a button on click (Safari)', () => {
  it('returns focus to the control that was pressed even though it never held focus', () => {
    const { rerender } = render(<><button>opener</button><Trap active={false} label="a" /></>);
    const opener = byText('opener');
    // Safari: the press does not focus the button, so activeElement stays <body>.
    (document.activeElement as HTMLElement | null)?.blur();
    fireEvent.pointerDown(opener);
    expect(document.activeElement).toBe(document.body);

    rerender(<><button>opener</button><Trap active label="a" /></>);
    expect(document.activeElement).toBe(byText('a-first'));
    rerender(<><button>opener</button><Trap active={false} label="a" /></>);
    expect(document.activeElement).toBe(opener);
  });
});
