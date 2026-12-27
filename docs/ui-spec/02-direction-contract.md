---
id: UI-DIR-01
title: Direction contract
status: Approved
owner: Product owner
reviewed: 2026-12-27
commit: e1bf3eb
features: [F-01, F-06, F-08, F-09, F-10, F-11, F-17, F-19]
adrs: [0007, 0009]
sources:
  - src/i18n/index.ts
  - src/hooks/useDirection.ts
  - src/utils/bidi.ts
  - src/utils/__tests__/bidi.test.ts
  - src/App.tsx
  - src/components/Header.tsx
  - src/components/Footer.tsx
  - src/components/CenterPanel.tsx
  - src/components/ConversationHistory.tsx
  - src/components/LeftPanel.tsx
  - src/components/RightPanel.tsx
  - src/components/panels/PanelDisclosure.tsx
  - src/components/cards
  - src/components/analytics
  - src/components/charts
  - src/components/reports
  - src/components/onboarding
  - src/components/AuthPage.tsx
  - src/components/AccountSettingsPage.tsx
  - src/components/AccountDeletedPage.tsx
  - src/components/MobileMenuOverlay.tsx
  - src/components/NotificationsPanel.tsx
  - src/components/HelpSupportModal.tsx
  - src/components/InviteFriendsModal.tsx
  - src/components/SubscriptionModal.tsx
  - src/components/PrivacyModal.tsx
  - src/components/TermsModal.tsx
  - src/components/MicConsentModal.tsx
  - src/components/WelcomeModal.tsx
  - src/components/activity/ActivityExitDialog.tsx
  - tests/ui-agent/specs/features/locale/direction.spec.ts
  - tests/ui-agent/specs/features/locale/locale.spec.ts
  - tests/ui-agent/specs/features/locale/rtl-dark.spec.ts
  - tests/governance/ui-direction-contract.test.ts
scenarios: [AUTH-01, AUTH-03, AUTH-04, ONB-04, HDR-01, HDR-02, HDR-03, HDR-04, LFT-01, LFT-02, RGT-01, RGT-11, CTR-01, CTR-11, CTR-12, CTR-15, CRD-15, CRD-26, CRD-27, CRD-28, CRD-29, CRD-44, LGL-01, MOB-01, MOB-03, A11Y-02, A11Y-04, I18N-01, I18N-02, I18N-03, I18N-04, I18N-05, I18N-06, I18N-07]
snapshots: []
supersedes: null
open_questions:
  - "useDirection() returns the string ltr | rtl today; plan target is { dir, isRtl }. Migrate one surface at a time with characterization tests (D6) after owner approval; do not sweep."
  - "Ad-hoc i18n.language === ar-SA checks remain in auth, account, settings, overlay, onboarding, report formatting and digit-pinning code; migrate as each surface is approved."
  - "The CenterPanel main and composer wrappers have no dir; only the textarea sets dir. Logical utilities on the textarea resolve RTL while sibling positioned controls resolve inherited LTR. Decide the composer shell rule (visible change, gated)."
  - "ConversationHistory log, ActivityExitDialog and paused notices inherit global LTR; decide per-surface dir (visible change, gated)."
  - "NotificationsPanel stays physically right (right-0) in both locales; decide whether it mirrors to the logical end (visible change, gated)."
  - "The mobile bottom grid keeps DOM column order resources -> interview -> controls while each tab reverses icon/text order; decide whether tab columns also mirror (visible change, gated)."
  - "Left and right panel asides have no dir; headers mirror rows/chevrons while content inherits LTR except opt-in children such as analytics and cards. Decide whether to set dir on the aside (visible change, gated)."
  - "AccountDeletedPage sets dir for ar-SA but has no Arabic E2E scenario; Subscription, MicConsent, Privacy, Terms and Welcome overlays are not all covered by direction scenarios yet."
  - "bidi.ts is not wired. Choose <bdi> vs dir=auto per mixed-content surface and confirm the representative corpus before any DOM change (gated)."
  - "AuthPage inputs inherit LTR from the root; decide whether to add explicit dir=ltr to credential/email fields as in account settings (DOM change, gated)."
  - "Arabic-facing cards and report scorecard pin numberingSystem: latn (ASCII digits); other surfaces use locale defaults. Confirm whether ASCII digits are a global policy."
  - "Global root LTR is owner-approved; changing it requires a C3 decision."
---

# Direction contract

**Purpose:** state how left-to-right and right-to-left behavior works in ImmiGO today, surface by surface, and fix the rules new code must follow (plan §8.3, GAP-11, E-06).

**Owner / features:** F-01, F-06, F-08, F-09, F-10, F-11, F-17, F-19; ADRs 0007, 0009.

## Global direction strategy

- **The root stays LTR in every locale.** `<html>` carries the normalized locale in `lang` and `dir="ltr"`; `getLanguageDirection()` always returns `'ltr'` and `applyLanguageDirection()` sets `document.documentElement.lang` plus `dir="ltr"` (`src/i18n/index.ts`). `i18n` calls it on every `languageChanged` event and at startup.
- **This is an explicit, owner-approved strategy** (plan §8.3). It is not a missing RTL implementation. Changing the root direction to `rtl` for `ar-SA` is a design-system/architecture change and requires a C3 decision.
- **RTL is opted into per surface** with `dir="rtl"` or `useDirection()`. `useDirection()` returns `'rtl'` only when `i18n.language === 'ar-SA'`, otherwise `'ltr'`. Plan target is one shared helper returning `{ dir, isRtl }`; see the gated migration note below.
- **Ad-hoc expressions remain** such as `i18n.language === 'ar-SA'` in `App.tsx`, `AccountSettingsPage`, `ApplicationSettingsModal`, `HelpSupportModal`, `InviteFriendsModal`, `MicConsentModal`, `MobileMenuOverlay`, `NotificationsPanel`, `PrivacyModal`, `SubscriptionModal`, `TermsModal`, `WelcomeModal`, `AccountDeletedPage`, onboarding steps, report formatting and digit-pinning code. New code must use `useDirection()` or a component that sets `dir`; do not add new ad-hoc checks.
- **Credentials and machine-readable values are a deliberate LTR exception.** Email addresses, passwords, share links and similar values use `dir="ltr"` even inside an RTL container. Arabic prose never uses `dir="ltr"`.

## Per-surface contract

The table records what the code does at the commit above. Rows marked in **Open questions** or with a "none yet" scenario are known gaps, not approved behavior to copy.

| Surface | Direction today | What mirrors / stays | Directional vs identity icons | Numbers and dates | Isolation | Scenario(s) |
|---|---|---|---|---|---|---|
| **Document root and shell** | `<html>` is always `dir="ltr"`, `lang` = active locale. `App` workspace roots have no `dir`. | Shell stays LTR. Physical panel order stays left panel on the left, centre, right panel on the right; RTL is opted into per surface. | Logo is an identity icon and is never rotated or mirrored. Shell itself has no directional icons. | No shell-level formatter; surfaces that format dates or numbers use `Intl.*` with the active locale. | None at the root; each surface owns its `dir` and isolation. | I18N-02, I18N-04, A11Y-02 |
| **Header and footer** | `Header` and `Footer` have no `dir`; both inherit root LTR. Copy comes from the active locale catalog. | Header control positions and footer layout stay LTR; labels are translated but controls are not rearranged. | Logo, bell, user, settings, help, gift and menu icons are identity icons; none mirror. | Notification counts and labels use the locale catalog; no directional date formatting is owned here. | None; Arabic labels render inside the inherited LTR shell. | I18N-01, HDR-01, HDR-02, HDR-03, LGL-01 |
| **Left and right panels** | `<aside>` has no `dir` and inherits LTR. Top header rows and `PanelDisclosure` header buttons apply `flex-row-reverse` in RTL; collapse/expand chevrons swap via `useDirection()`/`isRtl`. Inner analytics, charts and cards set their own `dir`. | Header row order and chevrons mirror. Physical panel sides stay left and right. Section body inherits LTR unless a child opts into RTL. | Directional `ChevronLeft`/`ChevronRight` swap in panel headers and RightPanel rows; vertical chevrons are unchanged. Section and identity icons (library, clock, gift, document) do not rotate. | Analytics and calendar children format numbers and dates through `Intl.*` with the active locale. | None on the panel container; mixed content relies on browser bidi until `<bdi>` wiring is approved. | I18N-04, LFT-01, LFT-02, RGT-01, RGT-11 |
| **Center panel and composer** | `main` and composer wrappers have no `dir`. Only the textarea `[data-testid="centerpanel-input"]` sets `dir={direction}` (`rtl` in ar-SA). Placeholder and aria label come from the catalog. | Textarea text and its logical padding mirror. The surrounding wrapper still inherits LTR, so sibling positioned controls (`start-1.5`, `end-1.5`) resolve against LTR while the textarea resolves its own padding against RTL. See open question. | `Send` is not rotated today; voice, mic and exit glyphs are unchanged. No directional arrows are used here. | Timer uses `Intl.NumberFormat(i18n.language)` with two digits and grouping off. | Textarea `dir` handles typed direction; user answers with embedded Latin are not wrapped in `<bdi>`. | I18N-04, CTR-01, CTR-15, MOB-03 |
| **Conversation history and messages** | `role="log"` and the message list have no `dir` and inherit LTR. Bubble row direction uses `flex-row-reverse` for the user role and `flex-row` for the assistant role, not the locale. | User/assistant bubble sides are tied to role, not locale; the conversation column itself stays LTR. | Officer avatar uses the logo (identity); bubbles have no directional icons. | Day separators and timestamps use `toLocaleDateString(i18n.language, ...)`. | None; mixed Arabic/Latin answers are not isolated with `<bdi>` yet. | CTR-01, CTR-15, I18N-02 |
| **Cards and card actions** | `CardHost`, `CardFrame`, Daily Brief, Welcome Back, Resume Interview, Interview Not Started, Session Summary, Interview Report content and Activity-in-progress banner set `dir={direction}` at their root (RTL in ar-SA). | Card container, grid rows, action order and logical spacing follow the card's `dir`. Card content wraps inside the same fit rules in both directions. | `ReportDecision` `ArrowRight` rotates with `rtl:rotate-180`. Close X, checkmarks, status icons and the logo are identity icons and stay unrotated. | Arabic card formatters pin `numberingSystem: 'latn'` (ASCII digits) in Daily Brief, Welcome Back, Resume Interview, Session Summary and Report Scorecard. Other formatters use the locale default. | No `<bdi>` around mixed card copy; report body mix relies on inherited card direction. | CRD-15, CRD-26, CRD-27, CRD-28, CRD-29, CRD-44, I18N-02 |
| **Analytics and charts** | `CategoryMastery`, `MetricTile`, `ProgressPanel`, `SessionAnalytics`, `ProgressCharts` and `SegmentBar` set `dir={direction}` on their root. | Tile grids, bars, labels and value alignment follow their container direction. Bars are proportional blocks, so there is no directional axis glyph to mirror. | No directional icons; trend/status icons are identity icons. | Numbers and dates use `Intl.*` with the active locale (the Activity Calendar unit tests cover ar-SA labels and formatting). | None; chart labels are short localized strings and values. | LFT-01, LFT-02 |
| **Reports, facts and print** | `ReportArchive`, `ReportFactsView` and `ReportMarkdown` set `dir={direction}`. `reportFactsSections` chooses direction from `facts.language`. `printReport` writes `<html lang dir>` with the passed direction, which is `rtl` for ar-SA. | Report page, tables and facts follow report direction; the printed document is fully RTL in ar-SA. | Check marks and report icons are identity icons; no directional arrow is used in print. | Report Scorecard dates use locale short month/day with `latn` digits in ar-SA; print and markdown use locale formatting. | Markdown/facts mix Latin acronyms and Arabic prose without `<bdi>`; no isolation yet. | CRD-28 (unit: `printReport.test.ts`, `ReportMarkdown.test.tsx`) |
| **Onboarding** | `OnboardingShell` dialog sets `dir={dir}` (`rtl` in ar-SA, asserted by ONB-04). `LearningModeStep` and `ProfileQuestion` pass `isRtl` to radio-group key handling. | Dialog layout, header row and footer buttons mirror. Radio-group Left/Right keyboard keys swap in ar-SA. | `OnboardingShell` back `ArrowLeft` and `OnboardingButton` next `ArrowRight` rotate with `rtl:rotate-180`. `OptionGlyph` is fixed `dir="ltr"` and `WelcomeStep` decorative arrow strip is fixed `dir="ltr"`; flags, option glyphs and logo stay unmirrored. | Step label comes from the locale catalog; no independent date formatter. | Option glyphs are explicitly LTR; onboarding copy has no `<bdi>` isolation yet. | ONB-04 |
| **Auth page** | Sign-in/sign-up page has no `dir`; it inherits root LTR. Choosing ar-SA in `#language` updates `html lang` and keeps `html dir="ltr"` (I18N-07). | The page and form stay physically LTR in Arabic: icons use physical `left-4`, the password toggle uses `right-3`, and fields use `pl-*`/`pr-*`. Arabic labels render inside that LTR layout. | Logo, user, mail, key and eye/eye-off icons are identity icons; no direction icon swaps. | Time-zone preview label is localized; no direction-specific date format. | Inputs inherit LTR; unlike account settings, AuthPage inputs do not set explicit `dir="ltr"` (open question). | AUTH-01, AUTH-03, I18N-07 |
| **Mobile navigation and menu** | Bottom nav is `grid grid-cols-3` with no `dir`; each tab button adds `flex-row-reverse` in ar-SA. Mobile menu dialog sets `dir` RTL in ar-SA; LTR anchors `left-0`, RTL anchors `right-0`; menu rows use `space-x-reverse`/`text-right` and badge `mr-auto`. | Tabs keep DOM column order resources -> interview -> controls while each tab's icon/label row reverses. Menu overlay mirrors its anchor side and row order. | Tab and menu icons (book, chat, sliders, settings, bell, gift, help, user, logout) are identity icons; none rotate. | No numbers or dates owned here. | None; menu copy is localized. | I18N-06, HDR-04, MOB-01, MOB-03 |
| **Overlays and dialogs** | `dir` is set explicitly to RTL in ar-SA on Application Settings, Notifications, Help/Support, Invite Friends, Subscription, Privacy, Terms, Mic Consent, Welcome, the session-replaced dialog and the RightPanel mode-decision dialog. `HelpPopover` sets `dir={direction}`. Notifications stays physically right (`right-0`) in both locales. Privacy and Terms set inner `main dir="auto"`; Help message textarea sets `dir="auto"`. | Dialog chrome, rows and action order follow the dialog's `dir`, except Notifications stays right-anchored. Legal content inside `main dir="auto"` follows its own first strong character, independent of the chrome. | Close X, chevrons in accordions, status and advisory icons are identity icons. Help accordion `ChevronDown` rotates 180 when opened (state change, not locale mirroring). | Notification timestamps and settings use `Intl.*` with the active locale unless explicitly formatted. | Help email and Invite link are explicit `dir="ltr"`; Help message and legal body are `dir="auto"`; other overlay copy has no `<bdi>` yet. | I18N-02, I18N-05, HDR-01, HDR-03, LGL-01 |
| **Account settings and account deleted** | `AccountSettingsPage` outer wrapper sets `dir` RTL in ar-SA and its dialog inherits it; email, new password and confirm password inputs are explicit `dir="ltr"`. `AccountDeletedPage` root sets `dir` RTL in ar-SA (unit coverage only). | Settings layout, labels and rows mirror with the container; credentials stay LTR; the delete-confirm input inherits RTL. Account-deleted page layout mirrors. | Back arrow rotates 180 in Arabic; close X, lock, user and warning icons are identity icons. | No dedicated date or number formatting in these surfaces. | Credentials are `dir="ltr"`; the delete-confirm input has no explicit isolation. | HDR-02, I18N-02, I18N-05 (AccountDeletedPage unit only — no E2E scenario yet) |
| **Activity exit and paused notices** | `ActivityExitDialog` has no `dir`; it inherits global LTR. Paused notices inside the centre panel inherit LTR. Copy is passed localized from the caller. | Dialog action grid keeps inherited LTR orientation and DOM order; it does not mirror in ar-SA. | No directional icons; no icon is rotated. | No numbers or dates; answered counts are interpolated in copy. | None; dialog title/body not isolated. | CTR-11, CTR-12 |
| **Mixed content and bidi isolation** | `src/utils/bidi.ts` provides `firstStrongDirection()` (the `dir="auto"` first-strong rule) and `isolateBidi()` (Unicode FSI U+2068 / PDI U+2069 wrappers). Not wired into any component yet. | No DOM mirrors yet; helpers are pure functions. Inline DOM mixed content will use `<bdi>` or `dir="auto"`; plain-text assembled output will use `isolateBidi()`; machine values stay `dir="ltr"`. | Not applicable to icons. | Digit policy follows the card `latn` rule where formatted; first-strong skips digits and punctuation. | `<bdi>` for inline mixed copy, `dir="auto"` for editable or content-dependent blocks, FSI/PDI for plain-text output, `dir="ltr"` only for machine-readable values. | Unit only (`src/utils/__tests__/bidi.test.ts`) — no E2E scenario yet |

## Bidi isolation rules

1. **Do not force a Latin direction on Arabic prose.** `dir="ltr"` is reserved for machine-readable values such as emails, passwords and share links. Arabic text, labels and messages keep the surface direction or use `dir="auto"` when the content language is unknown.
2. **Inline mixed content uses `<bdi>`.** Emails, URLs, IDs/forms (`N-400`, receipt numbers) and English acronyms embedded in an Arabic sentence must be wrapped in `<bdi>` (or an element with `dir="auto"`) when such a surface is wired. Today only Help message, Privacy and Terms use `dir="auto"`; Help email and Invite link use `dir="ltr"`.
3. **Plain-text composition uses Unicode isolates.** When a string is assembled outside JSX (exports, notifications, accessible names, printed snippets), wrap mixed values with `isolateBidi(value)` from `src/utils/bidi.ts` so the value cannot reorder adjacent Arabic. `firstStrongDirection(text)` mirrors the browser's `dir="auto"` first-strong rule; digits and punctuation are weak and return `null` when no letter is present, so callers apply the document default `ltr`.
4. **Editable or content-dependent blocks use `dir="auto"`.** Free text that may be Arabic or English (Help message textarea, legal content) uses the first strong character to resolve itself; the surrounding chrome remains in its own direction.
5. **Digits and dates use the locale formatter.** `Intl.*` receives the active locale. Arabic-facing cards and Report Scorecard deliberately pass `numberingSystem: 'latn'` for ASCII digits; whether that becomes a global rule is an open question.
6. **No string concatenation across direction boundaries.** Do not concatenate Arabic copy and Latin IDs into one unisolated text node; isolate the Latin value first.

## Target helper shape (gated migration)

- `useDirection()` currently returns `'ltr' | 'rtl'`. Plan §8.3 target is one shared helper, `useDirection()` (or a `<Directional>` wrapper), returning `{ dir, isRtl }` to replace the ad-hoc `i18n.language === 'ar-SA'` expressions.
- This is a **per-surface migration** (D6): one surface per change with characterization tests first, never a sweep. It is code change and remains gated until this Draft contract is approved and any visible effect has an impact note.
- `src/utils/bidi.ts` is added and unit tested, but **not imported by any component**. Wiring `<bdi>`, `dir="auto"` or `isolateBidi()` into DOM or text output changes rendered markup and is gated.

## Open questions and gated work

- **Composer shell direction:** only the textarea has `dir`; decide whether the composer/main wrapper should also carry `dir` so sibling positioned controls and logical padding resolve against the same direction. Visible geometry change, gated.
- **Conversation history:** the log has no `dir`; bubble rows are keyed to role rather than locale. Decide whether to set `dir={direction}` on the log or bubbles. Visible change, gated.
- **Activity exit/paused notices:** inherit LTR; decide whether to apply `dir={direction}`. Visible change, gated.
- **Notifications side:** stays physically right (`right-0`) in ar-SA; decide physical side vs logical end. Visible change, gated.
- **Mobile tab column order:** grid owns DOM order while tab icons/labels reverse; decide whether the three tab columns also mirror. Visible change, gated.
- **Panel asides:** no `dir`; header rows mirror, content inherits LTR unless a child opts in. Decide whether to set `dir` on the aside and how inner sections respond. Visible change, gated.
- **AuthPage fields:** inherit LTR; decide whether to mark credential/email fields with explicit `dir="ltr"` as AccountSettings does. DOM attribute change, gated.
- **Digit policy:** Arabic cards and Report Scorecard pin `latn`; other surfaces use locale defaults. Confirm whether ASCII digits are global. Copy/number change, gated.
- **Isolation rollout:** choose `<bdi>` vs `dir="auto"` per surface and expand the mixed-content corpus before wiring `bidi.ts`. DOM change, gated.
- **Coverage gaps:** AccountDeletedPage has unit coverage only; Subscription, MicConsent, Privacy, Terms and Welcome overlays do not all have dedicated direction scenarios.
- **Global root direction:** remains LTR by owner approval; any change requires a C3 decision.

## Prohibited patterns

- Changing the global document direction to RTL without a C3 decision.
- Adding a new surface without either setting `dir` explicitly or inheriting a documented container direction, and without an isolation decision for mixed content.
- Forcing `dir="ltr"` on Arabic prose; applying `dir="ltr"` to anything other than a machine-readable value exception.
- Rotating or mirroring identity icons (logo, flags, check marks, clocks, media transport, status icons).
- Relying on ad-hoc `i18n.language === 'ar-SA'` checks in new code instead of `useDirection()`.
- Mirroring only some rows of a surface, or using physical left/right utilities on a new RTL surface where logical utilities exist.
- Wiring `<bdi>`, `dir="auto"` or `isolateBidi()` into a visible surface as a drive-by refactor; each surface is a gated change.
- Treating an open question in this document as approved behavior.

## Test map

- **Unit:** `src/utils/__tests__/bidi.test.ts` (first-strong rule over Arabic-first, Latin-first, digit/punctuation-neutral and mixed corpus; isolate wrapper boundaries and text preservation).
- **Governance:** `tests/governance/ui-direction-contract.test.ts` (front matter, scenario registry links, per-surface rows, global LTR invariants and bidi rules).
- **Playwright direction scenarios:** `tests/ui-agent/specs/features/locale/direction.spec.ts` — I18N-04 (desktop centre textarea and panel header mirroring), I18N-05 (overlay `dir=rtl` and isolation on Help email, Invite link and Account Settings email), I18N-06 (mobile nav tab row reversal and menu dialog RTL anchor), I18N-07 (anonymous auth language switch to ar-SA keeps root and fields LTR).
- **Existing RTL/locale coverage:** `locale/rtl-dark.spec.ts` (ONB-04, CRD-15), `locale/locale.spec.ts` (I18N-01, I18N-02, I18N-03), `cards/card-layout.spec.ts` (CRD-26 to CRD-29), `cards/card-action-geometry.spec.ts` (CRD-36 to CRD-45), plus unit coverage for ActivityCalendar, ProgressCharts, printReport, ReportMarkdown, PanelSection, PanelHeaders, helpPositioning, CardFrame/CardLayering and AccountDeletedPage.
- **Not yet covered:** dedicated scenarios for AccountDeletedPage, Subscription, MicConsent, Privacy, Terms, Welcome, session-replaced dialog, RightPanel mode dialog, composer geometry in RTL, conversation history and activity exit dialog direction.
