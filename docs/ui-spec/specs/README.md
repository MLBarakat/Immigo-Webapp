# UI component contracts (Phase 2)

**Status:** the seven component contracts are **Approved** (owner approval recorded 2026-12-27; plan §6.3, README); the Phase 1B primitive contract `primitives.md` is **Draft** pending owner review. They describe the code and tests as they were when written (`commit: da7cae9`); later code changes are tracked through their own receipts and updates to the affected contract. Where code and a reference HTML disagree, the disagreement is listed under open questions for a decision-log entry; agents do not choose. Open questions remain open until the owner decides them.

| Order | Contract | File | Main components |
|---|---|---|---|
| 1 | Card system | `card-system.md` | `CardStage`, `CardHost`, `CardFrame`, `CardActionGrid`, seven cards, `ActivityInProgressBanner`, `ReasonChips` |
| 2 | Composer and activity lifecycle | `composer-activity.md` | `ChatInput`, `EndedComposer`, `ActivityExitButton`, `ActivityExitDialog`, `InterviewPausedNotice`, `VoiceHub` |
| 3 | Panel primitives | `panel-primitives.md` | `PanelSection`, `PanelSubsection`, `PanelDisclosure`, `PanelStack`, `PanelLayoutProvider`, `HelpPopover` |
| 4 | Overlays | `overlays.md` | Modals, drawers (`NotificationsPanel`, `MobileMenuOverlay`), `AppLoadingOverlay`, shared focus rules |
| 5 | Forms and settings | `forms-settings.md` | `AccountSettingsPage`, `ApplicationSettingsModal`, `AuthPage`, `FocusAreaCombobox`, `PasswordStrengthChecker` |
| 6 | Analytics and reports | `analytics-reports.md` | `ProgressPanel`, `CategoryMastery`, `ActivityCalendar`, `SessionAnalytics`, `ProgressCharts`, `MetricTile`, `SegmentBar`, report viewers |
| 7 | Shell | `shell.md` | `Header`, `Footer`, `AppLoadingOverlay`, `AccountDeletedPage`, `AuthPage` frame |
| 8 | Shared primitives (Phase 1B) | `primitives.md` (Draft) | `Button` (implemented and migrated to `CardActionGrid`); `Dialog`, fields, `Chip`, `Spinner`, `InlineError` pending |

Every contract uses the template in plan §6.2: purpose · owner/features · anatomy and semantics · variants · tokens · geometry · states · interaction/keyboard · responsive · light/dark · direction · a11y · copy keys · scenarios · snapshots · prohibited patterns.

"Tokens used" lists the **current** classes. The migration to semantic tokens (`tokens.json`) is Phase 1 and needs visual proof before landing; this contract does not authorise it.

## Related documents

- `../README.md` — authority map and spec header format.
- `../04-component-catalogue.md` — generated inventory; do not hand-edit.
- `../03-layout-and-responsive.md` — geometry contract (height buckets, panel defaults, scroll owners).
- `../../adr/0007-workspace-card-system.md`, `0009-workspace-panel-foundation.md`, `0011-learning-activity-lifecycle.md`.
