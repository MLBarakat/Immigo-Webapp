# ImmiGO Glossary

**Version:** 1.0.0 · **Date:** 2026-12-09

One line per learner-facing product term. Internal names (`SimulationMode`, database
columns, i18n keys) do not change when a displayed term changes.

| Term | Meaning |
|---|---|
| **Interview Simulation** | The timed, scored mock of the USCIS interview. Internal mode value remains `standard`. |
| **Practice** | Question drilling with feedback, retries and hints. |
| **Study** | Each question explained in order before you test yourself. |
| **Focus area** | One official USCIS question group (no "category", "topic" or "pool" in the UI). |
| **Not started** | No graded attempt yet for that question. |
| **Learning** | Started, but not yet consistently correct (engine `learning` or `shaky`). |
| **Strong** | Consistently correct (engine `solid` or `mastered`); "Mastered" is retired. |
| **Review again** | You knew it, then missed it (engine `lapsed`). |
| **Due today** | A scheduled check-in is due today; shown as a count, never a status. |
| **First try on your own** | A clean first attempt with no hint and no re-ask. |
| **Weekly Learning Goal** | The number of questions the learner aims to answer each Monday-start week. |
| **Coverage** | How much of the active question bank has been seen; never called mastery. |
| **Daily report** | One account-local report per day, with facts and a narrative. |
| **Progress** | The left-panel subsection that summarises simulations, reviews, goal, bank journey, first-try and activity. |

## Content and microcopy rules

These rules apply to every learner-facing string in the four locale files
(`en-US`, `es-ES`, `fr-FR`, `ar-SA`). They describe the code today; where the
code deviates, the deviation is listed as an open question under "Gated copy
findings". Agents do not silently fix copy — every copy change is gated by
plan §19.2.

### Sentence case

Learner-facing UI copy uses sentence case: capitalize the first word and
proper nouns only; do not use title case or ALL CAPS for buttons, labels,
headings or toast text. Existing examples: "Save Profile", "Continue",
"Retry", "Start interview", "Your account has been deleted". Internal names,
engine values, i18n keys and acronyms (USCIS, N-400, I-797C) are exempt.

### Button verb rules

Buttons lead with a verb that names the action: "Save", "Update Password",
"Delete Account", "Start interview", "Begin", "Retry", "Continue", "Dismiss",
"Clear Conversation". Avoid generic "OK", "Submit" or "Go" unless the
surrounding label already names the action. Destructive actions use an
explicit verb ("Yes, permanently delete", "Clear all") and are never the only
option next to a cancel.

### Error message shape

Error messages follow three parts in order:

1. **What happened** — plain statement of the failure, no stack traces or
   internal codes for learners ("Profile could not be saved.",
   "The review could not be loaded.").
2. **What is preserved** — what the learner did not lose ("Your progress is
   unchanged.", "Your answers are saved.").
3. **What to do** — the next step ("Try again.", "Please contact support.",
   "Open the summary or report to see what to work on next.").

Keep the tone neutral and encouraging; do not blame the learner.

### Empty-state shape

Empty states name the emptiness, say why, and offer a next step or hint:

- "You're all caught up." + "Practice reminders and session updates will appear here."
- "No focus areas found." (with the search still usable)
- "No question outcomes are available for this interview."
- "No answers in the last 14 days."

Never leave an empty container silent; always pair it with a hint or action.

### Reading-level target

Learner-facing copy targets approximately a lower-secondary reading level
(short sentences, common words, one idea per sentence). Civics content and
official form names (N-400, USCIS) are exempt. Avoid idioms, double negatives
and jargon; where a technical term is unavoidable, pair it with a plain
explanation.

### Banned and retired terms

The following terms must not appear in learner-facing copy in any locale:

- **Mastered** — retired; use "Strong".
- **category** — retired; use "Focus area".
- **pool** — retired; use "Question bank" or "bank".
- **topic** — retired; use "Focus area" or "Question".

The objective gate is `src/i18n/__tests__/retiredTerms.test.ts`, which asserts
none of the retired terms appear in any locale value.

### Locale rules and length budgets

All four locales change together; never hardcode copy or invent wording in one
locale only. Reuse an existing i18n key or stop with a C2 proposal.

Spanish and French strings regularly run 20–40 % longer than English, and
Arabic strings can be wider or wrap differently under RTL. Every component
that renders learner-facing text must have a locale length budget so a longer
string cannot clip, overflow its container, or push a control off-screen.
Budgets are per component and verified against the rendered UI, not by
character count alone:

| Component class | Budget guidance |
|---|---|
| Header icon buttons and labels | Short verbs/nouns; icon-only buttons keep an accessible name |
| Button / action labels | One to three words where possible; allow wrapping |
| Modal and page titles | Short; wrap to two lines max |
| Table cell and chip text | Truncate with tooltip only when a non-truncated path exists |
| Error and empty-state hints | Two short sentences max; allow wrapping |

Where a translated string cannot fit its budget without clipping, shorten the
English source (and all locales together) rather than shrinking the container
below the 24 px touch-target floor.

## Gated copy findings (report, do not fix)

These are deviations between the rules above and the code at this commit.
Each requires a §19.2 impact note before any copy change:

- Some error copy is technical jargon rather than the three-part shape
  ("System Intercept Exception: {{message}}", "An unknown network API error
  occurred."). Rewriting to "what happened · preserved · do" is gated.
- Several button labels use a noun phrase instead of a leading verb
  ("Learning Goals", "Weekly Learning Goal"). Converting to verb-led labels
  is gated.
- Length budgets per component are stated here but not yet measured against
  the rendered es-ES / fr-FR / ar-SA UI; clipping findings are gated visual
  changes.
- No term in this glossary may be added, removed or renamed without a C2
  proposal and all four locales updated together.

## Related

- `docs/ui-spec/00-ui-constitution.md` — UI invariants and change classes (C1/C2/C3).
- `docs/plans/ImmiGO_UI_Specification_and_Design_System_Implementation_Plan_v1.md` §8.4 Content and microcopy (GAP-13).
- `src/i18n/__tests__/retiredTerms.test.ts` — cheap objective gate for retired terms in locale files.

