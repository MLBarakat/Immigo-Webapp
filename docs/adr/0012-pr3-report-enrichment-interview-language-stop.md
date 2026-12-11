# ADR 0012 — PR-3 report enrichment, English outcomes, and the R-4 interview-language [STOP]

- **Status:** Accepted (PR-3 closed locally to `dev`)
- **Date:** 2026-12-11
- **Feature IDs:** F-04, F-06, F-08, F-17, F-19
- **Starting SHA:** `17fa406` (PR-2)

## Context

Build Plan v2 PR-3 (§§3.13, 4.2–4.4, 5) asks for, on top of the existing Interview Report
components (extend, never replace):

1. **English section outcomes (§4.2):** persist `reading_outcome` / `writing_outcome` on
   `mock_exams` (`passed | not_passed | skipped | not_required | null`) instead of only the
   legacy `reading_passed` / `writing_passed` booleans, so a skipped section is
   distinguishable from a failed one. Expand-only migration with named check constraints
   and a backfill (English off → `not_required`; legacy verdict → `passed`/`not_passed`;
   past skips cannot be told apart from failures and stay `not_passed` — documented).
2. **Answer↔message links (§4.3):** `answer_client_message_ids text[]` on
   `mock_exam_answers` and `graded_answers`, populated from client-sent ids that the
   handler validates against the owner's `messages` rows (≤ 2 ids). This powers the
   report's "You said" lines server-side.
3. **Report enrichment (§3.13):** tile definitions, last-5 simulations chart/table
   against the pass mark, missed-focus-areas section, "You said" (both turns on
   follow-ups, fallback copy when missing), partial badge ("Partly correct — counted as
   incorrect"), English outcome labels with detail lines, interview duration next to the
   question bank, and miss chips in the decision section. All `MockExamReview` additions
   are optional so old reports render exactly as today.
4. **Interview language (§4.4 / R-4):** an `interview_language` column on `mock_exams`
   (default `en-US`, check-constrained to the four supported locales, indexed).

## Decision

- Ship 1–3 as above. Writers set both the outcome column and the legacy boolean
  (`skipped` writes `*_passed: null`) so untouched readers keep working; the review
  builder derives outcomes from the persisted columns with a legacy fallback, and the
  `not_required` case is derived from `include_english_simulation` when English was off.
- **R-4 officer-language behavior is a §10 [STOP] and is not shipped.** The
  `interview_language` column ships (expand-only, default `en-US`), but no non-English
  officer copy and no cross-language grading is enabled: the bank matcher is exact-match
  English-only, there are no cross-language grading fixtures, and native review is not
  available for es-ES/fr-FR/ar-SA officer copy. Enabling it waits for an owner decision
  plus native review and grading fixtures.
- Internal engine readers (`reporting/compute.ts`, `recommendation/types.ts`) keep the
  legacy `readingPassed`/`writingPassed` facts **[VERIFY]**: skipped sections write
  `null`, which those readers filter out, so behavior for the engine is unchanged while
  the report gains the four-way outcome. Migrating the engine facts to outcomes is a
  follow-up, not required for correctness here.
- No new runtime dependency; no contract change beyond the documented optional
  `MockExamReview` additions:
  `scorecard.history?`, `scorecard.english.readingOutcome/writingOutcome?`,
  `scorecard.civics.partial?`, `scorecard.durationMinutes?`, `missedFocusAreas?`,
  `questionOutcomes[].focusCategoryId?`, `questionOutcomes[].youSaid?`.

## Consequences

- Old reports (without the new fields) render the pre-PR-3 layout unchanged.
- Skipped English sections are now visible as such in the report; the markdown report
  records "English reading: skipped."-equivalent copy.
- `docs/DATABASE.md` and `supabase/database-export/database.types.ts` regenerated from
  the local database (`db:verify` and `docs:db:check` pass).
- One previously-green test changed expectation for the §4.2 behavior change (skip
  writes `reading_outcome: 'skipped'` instead of `reading_passed: false`); the change is
  explained in the PR-3 receipt. No test was deleted, skipped, or weakened.
- es-ES/fr-FR/ar-SA strings are machine-authored and flagged in the receipt for native
  review before any non-English officer copy ships.

## Rollback

Drop index `idx_mock_exams_interview_language`, then the five added columns
(`mock_exams.interview_language`, `mock_exams.reading_outcome`,
`mock_exams.writing_outcome`, `mock_exam_answers.answer_client_message_ids`,
`graded_answers.answer_client_message_ids`). Backfilled outcome values are lost with the
columns; legacy `reading_passed`/`writing_passed` are untouched. Client/server code
reverts by reverting the PR-3 commit; old reports already render without the new fields.
