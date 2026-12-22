# Evidence notes (screenshots were not retained)

Playwright wipes `test-results/` at the start of each run, and the failing-run screenshots were overwritten by later runs. The evidence below is the text captured at the time.

## UIF-0001 / HDR-04 — Tab leaves the mobile menu while the Daily Brief is open
Probe (ui-mobile, persona P02-day0, Daily Brief NOT dismissed), `document.activeElement` after each Tab from the menu opening:

    INITIAL BUTTON Close menu            inDialog=true
    TAB 1   Account Settings              inDialog=true
    TAB 2   Application Settings          inDialog=true
    TAB 3   Manage Subscription           inDialog=true
    TAB 4   Help & Support                inDialog=true
    TAB 5   Invite a Friend               inDialog=true
    TAB 6   Not now   (Daily Brief)       inDialog=false   <- Logout skipped, focus left the aria-modal dialog
    TAB 7   Why this recommendation?      inDialog=false

Same probe with the Daily Brief dismissed first: Invite -> Logout -> Close menu -> Account Settings (trap works).
Spec HDR-04 failed 3 times in 8 executions on this build (twice before the probe, once in the first full run) and passed 5 of 5 afterwards, so it is intermittent.
F-10 invariant violated when it fails: "Modals trap focus".

## UIF-0002 / HDR-07 — notifications_enabled not persisted once
Failure text in `full-run-3.log` line 31: expected `{on:true,time:"00:01"}`, received `{on:false,time:"00:01"}` after toggling the switch and then filling the time. Passed in 1 earlier run and 3 of 3 repeats afterwards (4 of 5 executions green). Hypothesis (unproven): the second settings write (time) carried a stale `notifications_enabled=false`.

## UIF-0003 — "Practice session complete" notification never observed
Driven flows, each ended with the bell opened: text practice + End practice; text + voice start/stop; text + voice start/stop + End practice. None produced the entry. Source: `src/App.tsx` effect fires only when `manager.isSessionActive` goes true -> false with history > 0.
