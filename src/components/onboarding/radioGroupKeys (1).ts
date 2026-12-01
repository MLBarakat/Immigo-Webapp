import type { KeyboardEvent } from 'react';

/**
 * ARIA radiogroup keyboard pattern shared by the onboarding steps: arrows, Home and End
 * move focus between the group's radios, and the arrow direction follows reading direction.
 */
export function handleRadioGroupKeys(event: KeyboardEvent<HTMLElement>, isRtl: boolean): void {
  const forward = event.key === 'ArrowDown' || (event.key === 'ArrowRight' && !isRtl) || (event.key === 'ArrowLeft' && isRtl);
  const backward = event.key === 'ArrowUp' || (event.key === 'ArrowLeft' && !isRtl) || (event.key === 'ArrowRight' && isRtl);
  const radios = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]'));
  if (radios.length === 0) return;

  let next: number;
  if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = radios.length - 1;
  else if (forward || backward) {
    const current = radios.findIndex((radio) => radio === document.activeElement);
    next = (current + (backward ? -1 : 1) + radios.length) % radios.length;
  } else return;

  event.preventDefault();
  radios[next]?.focus();
}
