import type { ReactElement, ReactNode } from 'react';

import type { OnboardingIconProps } from './ids';

// F-17 PR-G1: local, dependency-free SVG icons for the three-step onboarding.
// These are presentational building blocks only; nothing imports them from the
// live flow until the wiring PR.

export function SvgIcon({ children, ...props }: OnboardingIconProps & { children: ReactNode }): ReactElement {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

export function Footsteps(props: OnboardingIconProps): ReactElement {
  return (
    <SvgIcon {...props}>
      <ellipse cx="7" cy="8" rx="2.5" ry="4" transform="rotate(-20 7 8)" />
      <ellipse cx="16" cy="16" rx="2.5" ry="4" transform="rotate(-20 16 16)" />
    </SvgIcon>
  );
}

export function Sparkles(props: OnboardingIconProps): ReactElement {
  return (
    <SvgIcon {...props}>
      <path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6L12 3Z" />
      <path d="M18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z" />
    </SvgIcon>
  );
}

export function Trend(props: OnboardingIconProps): ReactElement {
  return (
    <SvgIcon {...props}>
      <path d="M3 17l6-6 4 4 8-8" />
      <path d="M17 7h4v4" />
    </SvgIcon>
  );
}

export function Calcheck(props: OnboardingIconProps): ReactElement {
  return (
    <SvgIcon {...props}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4M8 15l2.5 2.5L16 12" />
    </SvgIcon>
  );
}

export function Capitol(props: OnboardingIconProps): ReactElement {
  return (
    <SvgIcon {...props}>
      <path d="M3 10h18L12 4 3 10Z" />
      <path d="M5 10v10M9 10v10M15 10v10M19 10v10M3 20h18" />
    </SvgIcon>
  );
}

export function Mic(props: OnboardingIconProps): ReactElement {
  return (
    <SvgIcon {...props}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6" />
    </SvgIcon>
  );
}

export function Heart(props: OnboardingIconProps): ReactElement {
  return (
    <SvgIcon {...props}>
      <path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10Z" />
    </SvgIcon>
  );
}

export function Alarm(props: OnboardingIconProps): ReactElement {
  return (
    <SvgIcon {...props}>
      <circle cx="12" cy="13" r="8" />
      <path d="M12 9v4l3 2M5 4l3-2M19 4l-3-2" />
    </SvgIcon>
  );
}

export function Hourglass(props: OnboardingIconProps): ReactElement {
  return (
    <SvgIcon {...props}>
      <path d="M6 3h12M6 21h12M7 3v4l5 5-5 5v4M17 3v4l-5 5 5 5v4" />
    </SvgIcon>
  );
}

export function Summit(props: OnboardingIconProps): ReactElement {
  return (
    <SvgIcon {...props}>
      <path d="M2 20l7-12 4 6 2-3 7 9H2Z" />
      <path d="M7.5 11l1.5-3 1.5 3" />
    </SvgIcon>
  );
}

export function Envelope(props: OnboardingIconProps): ReactElement {
  return (
    <SvgIcon {...props}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </SvgIcon>
  );
}

export function Seed(props: OnboardingIconProps): ReactElement {
  return (
    <SvgIcon {...props}>
      <path d="M12 21V11" />
      <path d="M12 11c-4 0-6-2-6-6 4 0 6 2 6 6ZM12 11c4 0 6-2 6-6-4 0-6 2-6 6Z" />
    </SvgIcon>
  );
}

export function Sprout(props: OnboardingIconProps): ReactElement {
  return (
    <SvgIcon {...props}>
      <path d="M12 21v-9" />
      <path d="M12 14C8 14 6 11 6 7c4 0 6 3 6 7ZM12 12c4 0 6-3 6-7-4 0-6 3-6 7Z" />
    </SvgIcon>
  );
}

export function Potplant(props: OnboardingIconProps): ReactElement {
  return (
    <SvgIcon {...props}>
      <path d="M5 14h14l-1.5 7h-11L5 14Z" />
      <path d="M12 14V7M12 10C9 10 8 8 8 5c3 0 4 2 4 5ZM12 9c3 0 4-2 4-5-3 0-4 2-4 5Z" />
    </SvgIcon>
  );
}

export function Tree(props: OnboardingIconProps): ReactElement {
  return (
    <SvgIcon {...props}>
      <path d="M12 21v-5" />
      <path d="M12 3 6 12h3l-4 6h14l-4-6h3L12 3Z" />
    </SvgIcon>
  );
}

export function Abc(props: OnboardingIconProps): ReactElement {
  return (
    <SvgIcon {...props}>
      <path d="M3 8V5h3a2 2 0 0 1 0 4H3M3 9v6" />
      <path d="M10 5h2.5a2.5 2.5 0 0 1 0 5H10M10 10h2.5a2.5 2.5 0 0 1 0 5H10" />
      <path d="M21 8a3 3 0 0 0-5 2 3 3 0 1 0 5 2" />
    </SvgIcon>
  );
}

export function Ear(props: OnboardingIconProps): ReactElement {
  return (
    <SvgIcon {...props}>
      <path d="M7 9a5 5 0 0 1 10 0c0 4-3 4-3 7a2 2 0 0 1-4 0" />
      <path d="M10 9a2 2 0 0 1 4 0" />
    </SvgIcon>
  );
}

export function Bubbles(props: OnboardingIconProps): ReactElement {
  return (
    <SvgIcon {...props}>
      <path d="M4 6h11a3 3 0 0 1 3 3v3a3 3 0 0 1-3 3H9l-4 3v-3a3 3 0 0 1-1-2V9a3 3 0 0 1 1-3Z" />
      <circle cx="19" cy="17" r="3" />
    </SvgIcon>
  );
}

export function Globe(props: OnboardingIconProps): ReactElement {
  return (
    <SvgIcon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" />
    </SvgIcon>
  );
}

export function Folder(props: OnboardingIconProps): ReactElement {
  return (
    <SvgIcon {...props}>
      <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
    </SvgIcon>
  );
}

export function Newdoc(props: OnboardingIconProps): ReactElement {
  return (
    <SvgIcon {...props}>
      <path d="M6 3h8l4 4v14H6V3Z" />
      <path d="M14 3v4h4M9 12h6M9 16h6" />
    </SvgIcon>
  );
}

export function Pencil(props: OnboardingIconProps): ReactElement {
  return (
    <SvgIcon {...props}>
      <path d="m4 20 4-1 11-11-3-3L5 16l-1 4Z" />
      <path d="m14 6 3 3" />
    </SvgIcon>
  );
}

export function Help(props: OnboardingIconProps): ReactElement {
  return (
    <SvgIcon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9a2.5 2.5 0 1 1 4 2c-1 .7-1.5 1.3-1.5 2.5M12 17h.01" />
    </SvgIcon>
  );
}

export function BadgeIcon({ label, ...props }: OnboardingIconProps & { label: string }): ReactElement {
  return (
    <SvgIcon {...props}>
      <circle cx="12" cy="12" r="9" />
      <text x="12" y="15" textAnchor="middle" fontSize="7" fill="currentColor" stroke="none">
        {label}
      </text>
    </SvgIcon>
  );
}

export function Badge50_20(props: OnboardingIconProps): ReactElement {
  return <BadgeIcon label="50/20" {...props} />;
}

export function Badge55_15(props: OnboardingIconProps): ReactElement {
  return <BadgeIcon label="55/15" {...props} />;
}

export function Badge65_20(props: OnboardingIconProps): ReactElement {
  return <BadgeIcon label="65/20" {...props} />;
}

export function None(props: OnboardingIconProps): ReactElement {
  return (
    <SvgIcon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="m6 6 12 12" />
    </SvgIcon>
  );
}

export function Users(props: OnboardingIconProps): ReactElement {
  return (
    <SvgIcon {...props}>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20a6 6 0 0 1 12 0" />
      <path d="M16 6a3 3 0 0 1 0 6M17 15a5 5 0 0 1 4 5" />
    </SvgIcon>
  );
}

export function Gradcap(props: OnboardingIconProps): ReactElement {
  return (
    <SvgIcon {...props}>
      <path d="m2 9 10-4 10 4-10 4L2 9Z" />
      <path d="M6 11v4c0 2 3 3 6 3s6-1 6-3v-4M22 9v6" />
    </SvgIcon>
  );
}

export function Book(props: OnboardingIconProps): ReactElement {
  return (
    <SvgIcon {...props}>
      <path d="M4 4h7a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4V4Z" />
      <path d="M20 4h-7a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h7V4Z" />
    </SvgIcon>
  );
}

export function Bulb(props: OnboardingIconProps): ReactElement {
  return (
    <SvgIcon {...props}>
      <path d="M9 18h6M10 21h4" />
      <path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5.9 1.2.9 2.1h5.2c0-.9.3-1.6.9-2.1A6 6 0 0 0 12 3Z" />
    </SvgIcon>
  );
}

