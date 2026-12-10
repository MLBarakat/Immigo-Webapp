# ADR 0010 — Report facts and the plan reporting block

- Status: Accepted
- Date: 2026-12-09
- Feature IDs: F-08, F-17

## Context

The Daily Progress Report stored only markdown. The Progress subsection needs
chartable numbers, and the report viewer must not recompute them on the client.
The recommendation plan already carries coverage, categories, items, pacing and
exam format, but no reporting summary.

## Decision

1. `daily_progress_reports.report_facts` stores one `ReportFactsV1` JSON object
   beside the markdown, written in the same upsert. The column is nullable and
   checked for object shape and a 24 KB ceiling. Old rows stay markdown-only.
2. `amplify/functions/shared/reporting/compute.ts` is the single builder. The
   aggregator and `computePlan` both call it, so the stored facts and the plan's
   `reporting` block cannot disagree.
3. `RecommendationPlan.reporting` is optional and carries only the review,
   first-try, activity and simulation summaries the left panel renders. It is
   absent when the engine is off.
4. Validators on both sides reject malformed blocks; the client falls back to
   markdown rather than repairing or synthesizing facts.
5. No readiness, probability, band or projected fields are stored or exposed.
   History responses drop readiness entirely; stored columns are unchanged.

## Consequences

- One extra JSONB column and one extra read field; no new endpoint or RPC.
- The aggregator builds a snapshot and plan even when the engine is off so facts
  exist for every report; only snapshot persistence and the next-step section
  remain engine-owned.
- Facts are a point-in-time record. A later answer does not rewrite an older
  report's facts.
