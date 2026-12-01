import type { ReactElement, ReactNode } from 'react';

import type { OnboardingIconProps } from './ids';

// F-17: the approved filled icon set for the three-step onboarding (design pack v4,
// "3-icon-inventory"). Local, dependency-free SVGs; every icon is decorative, so the
// option label carries the meaning. Each id is used by exactly one option.

function Glyph({ children, ...props }: OnboardingIconProps & { children: ReactNode }): ReactElement {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" {...props}>
      {children}
    </svg>
  );
}


export function Footsteps(props: OnboardingIconProps): ReactElement {
  return (
    <Glyph {...props}>
      <ellipse cx="7.6" cy="15.2" rx="2.7" ry="4.2" transform="rotate(-12 7.6 15.2)" fill="currentColor"/><circle cx="6.2" cy="9.4" r="1" fill="currentColor"/><circle cx="8.3" cy="9.1" r=".95" fill="currentColor"/><circle cx="10" cy="10" r=".85" fill="currentColor"/><ellipse cx="16.4" cy="10.2" rx="2.7" ry="4.2" transform="rotate(12 16.4 10.2)" fill="currentColor"/><circle cx="14.4" cy="4.9" r=".85" fill="currentColor"/><circle cx="16.1" cy="4.1" r=".95" fill="currentColor"/><circle cx="18.2" cy="4.5" r="1" fill="currentColor"/>
    </Glyph>
  );
}

export function Sparkles(props: OnboardingIconProps): ReactElement {
  return (
    <Glyph {...props}>
      <path d="M10 2.6l1.9 5.4 5.4 1.9-5.4 1.9-1.9 5.4-1.9-5.4-5.4-1.9 5.4-1.9z" fill="currentColor"/><path d="M18.2 13.6l.9 2.4 2.4.9-2.4.9-.9 2.4-.9-2.4-2.4-.9 2.4-.9z" fill="currentColor"/>
    </Glyph>
  );
}

export function Trend(props: OnboardingIconProps): ReactElement {
  return (
    <Glyph {...props}>
      <path d="M3 17.5l5.6-5.6 4 3.4L20.4 7.4" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/><path d="M14.6 6.6h6.3v6.3" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/>
    </Glyph>
  );
}

export function Calcheck(props: OnboardingIconProps): ReactElement {
  return (
    <Glyph {...props}>
      <rect x="3" y="5" width="18" height="16" rx="3.2" fill="currentColor"/><rect x="7" y="2.4" width="2.2" height="5" rx="1.1" fill="currentColor"/><rect x="14.8" y="2.4" width="2.2" height="5" rx="1.1" fill="currentColor"/><rect x="3" y="9.2" width="18" height="1.8" fill="#fff" opacity=".85"/><path d="M8.5 15.6l2.3 2.3 4.7-4.9" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </Glyph>
  );
}

export function Capitol(props: OnboardingIconProps): ReactElement {
  return (
    <Glyph {...props}>
      <path d="M12 2.4 2.6 7.6h18.8z" fill="currentColor"/><rect x="4.3" y="9" width="2.4" height="8.6" rx=".6" fill="currentColor"/><rect x="8.7" y="9" width="2.4" height="8.6" rx=".6" fill="currentColor"/><rect x="12.9" y="9" width="2.4" height="8.6" rx=".6" fill="currentColor"/><rect x="17.3" y="9" width="2.4" height="8.6" rx=".6" fill="currentColor"/><rect x="2.6" y="18.6" width="18.8" height="2.6" rx=".8" fill="currentColor"/>
    </Glyph>
  );
}

export function Mic(props: OnboardingIconProps): ReactElement {
  return (
    <Glyph {...props}>
      <rect x="8.6" y="2.4" width="6.8" height="12.4" rx="3.4" fill="currentColor"/><path d="M5.2 11.6a6.8 6.8 0 0 0 13.6 0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/><path d="M12 18.6v3M8.6 21.6h6.8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
    </Glyph>
  );
}

export function Heart(props: OnboardingIconProps): ReactElement {
  return (
    <Glyph {...props}>
      <path d="M12 20.6s-8.2-4.9-8.2-11a4.6 4.6 0 0 1 8.2-2.9 4.6 4.6 0 0 1 8.2 2.9c0 6.1-8.2 11-8.2 11z" fill="currentColor"/><path d="M6.6 11.4h2.6l1.4-2.4 2.2 4.6 1.4-2.2h3.2" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
    </Glyph>
  );
}

export function Alarm(props: OnboardingIconProps): ReactElement {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="13.2" r="7.6" fill="currentColor"/><path d="M12 9.4v4.1l2.7 1.7" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/><path d="M3.2 6.4 6.4 3.4M20.8 6.4l-3.2-3" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"/><path d="M7 20.2l-1.4 1.6M17 20.2l1.4 1.6" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
    </Glyph>
  );
}

export function Hourglass(props: OnboardingIconProps): ReactElement {
  return (
    <Glyph {...props}>
      <path d="M5.5 2.6h13v2c0 3.1-2.8 5.1-4.6 7.4 1.8 2.3 4.6 4.3 4.6 7.4v2h-13v-2c0-3.1 2.8-5.1 4.6-7.4C8.3 9.7 5.5 7.7 5.5 4.6z" fill="currentColor"/><path d="M9 19.2h6l-3-3.4z" fill="#fff" opacity=".9"/><path d="M9.4 6.6h5.2" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity=".9"/>
    </Glyph>
  );
}

export function Summit(props: OnboardingIconProps): ReactElement {
  return (
    <Glyph {...props}>
      <path d="M1.8 20.6 9 8.4l3.6 5.6 2.6-3.8 7 10.4z" fill="currentColor"/><path d="M9 8.6V2.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/><path d="M9.2 2.9l5 1.9-5 1.9z" fill="currentColor"/>
    </Glyph>
  );
}

export function Envelope(props: OnboardingIconProps): ReactElement {
  return (
    <Glyph {...props}>
      <rect x="2.6" y="5.2" width="18.8" height="13.6" rx="2.6" fill="currentColor"/><path d="M4.4 7.4l7.6 5.7 7.6-5.7" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
    </Glyph>
  );
}

export function Seed(props: OnboardingIconProps): ReactElement {
  return (
    <Glyph {...props}>
      <rect x="3" y="18.4" width="18" height="2.6" rx="1.3" fill="currentColor"/><ellipse cx="12" cy="13.2" rx="3.6" ry="4.6" fill="currentColor"/><path d="M11 10.6c.4-1 1-1.5 1.8-1.7" stroke="#fff" strokeWidth="1.3" strokeLinecap="round" opacity=".85" fill="none"/>
    </Glyph>
  );
}

export function Sprout(props: OnboardingIconProps): ReactElement {
  return (
    <Glyph {...props}>
      <rect x="3" y="18.4" width="18" height="2.6" rx="1.3" fill="currentColor"/><rect x="11.2" y="10.4" width="1.6" height="8.4" rx=".8" fill="currentColor"/><path d="M12 12.2C11 8.6 8 7.1 4.4 7.5c.4 3.6 3.6 5.4 7.6 4.7z" fill="currentColor"/><path d="M12 11.2c1-3.6 4-5.1 7.6-4.7-.4 3.6-3.6 5.4-7.6 4.7z" fill="currentColor"/>
    </Glyph>
  );
}

export function Potplant(props: OnboardingIconProps): ReactElement {
  return (
    <Glyph {...props}>
      <path d="M6.8 14.2h10.4l-1.5 7.4H8.3z" fill="currentColor"/><rect x="11.2" y="6.4" width="1.6" height="8" rx=".8" fill="currentColor"/><path d="M12 10.4C11.2 7.4 8.6 6 5.6 6.4c.4 3 3.1 4.6 6.4 4z" fill="currentColor"/><path d="M12 8.6c.8-3 3.4-4.4 6.4-4-.4 3-3.1 4.6-6.4 4z" fill="currentColor"/><path d="M12 12.6c.9-2.2 3-3.2 5.2-2.8-.4 2.2-2.6 3.3-5.2 2.8z" fill="currentColor"/>
    </Glyph>
  );
}

export function Tree(props: OnboardingIconProps): ReactElement {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="9.2" r="6.6" fill="currentColor"/><circle cx="7.4" cy="11.6" r="3.6" fill="currentColor"/><circle cx="16.6" cy="11.6" r="3.6" fill="currentColor"/><rect x="10.8" y="13.4" width="2.4" height="6.8" rx=".8" fill="currentColor"/><rect x="5" y="19.8" width="14" height="1.8" rx=".9" fill="currentColor"/>
    </Glyph>
  );
}

export function Abc(props: OnboardingIconProps): ReactElement {
  return (
    <Glyph {...props}>
      <rect x="1.6" y="12.2" width="7" height="8.6" rx="1.6" fill="currentColor"/><rect x="8.5" y="3.4" width="7" height="8.6" rx="1.6" fill="currentColor"/><rect x="15.4" y="12.2" width="7" height="8.6" rx="1.6" fill="currentColor"/><text x="5.1" y="19" textAnchor="middle" fontFamily="Inter" fontWeight="800" fontSize="6.2" fill="#fff">A</text><text x="12" y="10.2" textAnchor="middle" fontFamily="Inter" fontWeight="800" fontSize="6.2" fill="#fff">B</text><text x="18.9" y="19" textAnchor="middle" fontFamily="Inter" fontWeight="800" fontSize="6.2" fill="#fff">C</text>
    </Glyph>
  );
}

export function Ear(props: OnboardingIconProps): ReactElement {
  return (
    <Glyph {...props}>
      <path d="M7.4 9.6a5.6 5.6 0 0 1 11.2 0c0 3.4-2.6 4.4-3.5 6.1-.8 1.5-.6 3.8-3.2 4.7-1.6.6-3.4-.2-3.9-1.8" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"/><path d="M10.6 10a2.4 2.4 0 0 1 4.8 0c0 1.4-1.4 1.8-1.8 3" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"/><path d="M3 8.6c-.6 1.2-.6 2.6 0 3.8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
    </Glyph>
  );
}

export function Bubbles(props: OnboardingIconProps): ReactElement {
  return (
    <Glyph {...props}>
      <path d="M4.4 2.8h9.4a2.6 2.6 0 0 1 2.6 2.6v4.6a2.6 2.6 0 0 1-2.6 2.6H8.2L4.8 15v-2.5h-.4A2.6 2.6 0 0 1 1.8 10V5.4a2.6 2.6 0 0 1 2.6-2.6z" fill="currentColor"/><path d="M11 9.6h9a2.6 2.6 0 0 1 2.6 2.6v4.4a2.6 2.6 0 0 1-2.6 2.6h-.6V21.6l-3.4-2.4H11a2.6 2.6 0 0 1-2.6-2.6v-4.4A2.6 2.6 0 0 1 11 9.6z" fill="currentColor" stroke="#fff" strokeWidth="1.4"/>
    </Glyph>
  );
}

export function Globe(props: OnboardingIconProps): ReactElement {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="9.6" fill="currentColor"/><ellipse cx="12" cy="12" rx="4" ry="9.6" fill="none" stroke="#fff" strokeWidth="1.5"/><path d="M2.6 12h18.8M4 7.4h16M4 16.6h16" stroke="#fff" strokeWidth="1.5"/>
    </Glyph>
  );
}

export function Folder(props: OnboardingIconProps): ReactElement {
  return (
    <Glyph {...props}>
      <path d="M2.8 6.6A2.2 2.2 0 0 1 5 4.4h4.4l2.2 2.4h7.4a2.2 2.2 0 0 1 2.2 2.2v9.2a2.2 2.2 0 0 1-2.2 2.2H5a2.2 2.2 0 0 1-2.2-2.2z" fill="currentColor"/><path d="M2.8 9.6h18.4" stroke="#fff" strokeWidth="1.3" opacity=".7"/>
    </Glyph>
  );
}

export function Newdoc(props: OnboardingIconProps): ReactElement {
  return (
    <Glyph {...props}>
      <path d="M6.4 2.4h7.8l5.4 5.4v12.4a1.6 1.6 0 0 1-1.6 1.6H6.4a1.6 1.6 0 0 1-1.6-1.6V4a1.6 1.6 0 0 1 1.6-1.6z" fill="currentColor"/><path d="M14.2 2.6v5.2h5.2" fill="none" stroke="#fff" strokeWidth="1.3" opacity=".8"/><path d="M12 11.6v6M9 14.6h6" stroke="#fff" strokeWidth="2" strokeLinecap="round"/>
    </Glyph>
  );
}

export function Pencil(props: OnboardingIconProps): ReactElement {
  return (
    <Glyph {...props}>
      <path d="M15.6 3.2l5.2 5.2L9.4 19.8l-6.2 1 1-6.2z" fill="currentColor"/><path d="M13.4 5.4l5.2 5.2" stroke="#fff" strokeWidth="1.5"/>
    </Glyph>
  );
}

export function Help(props: OnboardingIconProps): ReactElement {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="9.6" fill="currentColor"/><path d="M9.3 9.4a2.8 2.8 0 0 1 5.4 1c0 1.9-2.7 2.3-2.7 4" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round"/><circle cx="12" cy="17.6" r="1.2" fill="#fff"/>
    </Glyph>
  );
}

export function None(props: OnboardingIconProps): ReactElement {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="9.6" fill="none" stroke="currentColor" strokeWidth="2.4"/><path d="M5.2 18.8 18.8 5.2" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"/>
    </Glyph>
  );
}

export function Users(props: OnboardingIconProps): ReactElement {
  return (
    <Glyph {...props}>
      <circle cx="9" cy="8" r="3.6" fill="currentColor"/><path d="M2.2 19.6c0-3.5 3-5.8 6.8-5.8s6.8 2.3 6.8 5.8v.6H2.2z" fill="currentColor"/><circle cx="17.2" cy="8.8" r="2.9" fill="currentColor"/><path d="M16.9 14.1c3 .2 5.1 2 5.1 5v1.1h-4.9c.3-.6.4-1.2.4-1.9 0-1.6-.2-3.1-.6-4.2z" fill="currentColor"/>
    </Glyph>
  );
}

export function Gradcap(props: OnboardingIconProps): ReactElement {
  return (
    <Glyph {...props}>
      <path d="M12 3 1.2 8.7 12 14.4l8.4-4.4v5.8h2V8.7z" fill="currentColor"/><path d="M5.4 13.4v4c0 1.8 3 3.6 6.6 3.6s6.6-1.8 6.6-3.6v-4L12 16.8z" fill="currentColor"/>
    </Glyph>
  );
}

export function Book(props: OnboardingIconProps): ReactElement {
  return (
    <Glyph {...props}>
      <path d="M12 6.4C10.2 5.1 7.8 4.4 3.8 4.4v13.2c4 0 6.4.7 8.2 2 1.8-1.3 4.2-2 8.2-2V4.4c-4 0-6.4.7-8.2 2z" fill="currentColor"/><path d="M12 6.8v12.4" stroke="#fff" strokeWidth="1.3" opacity=".9"/>
    </Glyph>
  );
}

export function Bulb(props: OnboardingIconProps): ReactElement {
  return (
    <Glyph {...props}>
      <path d="M12 2.4a6.6 6.6 0 0 0-3.9 11.9c.6.5 1 1.2 1 2v.8h5.8v-.8c0-.8.4-1.5 1-2A6.6 6.6 0 0 0 12 2.4z" fill="currentColor"/><rect x="9.2" y="18.2" width="5.6" height="1.6" rx=".8" fill="currentColor"/><rect x="10" y="20.6" width="4" height="1.4" rx=".7" fill="currentColor"/>
    </Glyph>
  );
}
