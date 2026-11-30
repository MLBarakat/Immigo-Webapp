# Instruction for the coding agent (paste this)

Read `AGENTS.md`, then `docs/plans/PLAN-REC-01.md` (revision 1.1) and `docs/plans/ASSESSMENT-IT31.md`.

Status: only PR-00 is done. Onboarding v2 and the recommendation engine are NOT started. Do not claim otherwise.

Do these in order, one PR each, with a change receipt per PR:

1. **PR-00b (cleanup, small).**
   - Replace `docs/plans/assets/PLAN-REC-01/` with the contents of `design-references-PLAN-REC-01.zip` (lowercase `v2`, `v4`). Run `sha256sum -c SHA256SUMS` and `file v4/*.png v2/*.png`; every `.png` must be a real PNG.
   - Fix the provenance text in `civics-bank.2020-128.json` (`source`) and `__fixtures__/uscis-m1778-09-25.json`: state that the list was transcribed from a re-hosted copy of USCIS M-1778 (09/25) and cross-checked against USCIS M-1175 "One Nation, One People" (126 of 128 items identical; Q68 and Q80 differ only in textbook wording). Do not claim it was retrieved from uscis.gov unless you did that.
   - Revert unrelated lockfile changes (`package-lock.json`, `amplify/functions/package-lock.json`).
   - Add a conformance test case that feeds optional-word variants (parentheses dropped) through the matcher, marked as a known-gap list for the 24 variants in `matcher-probe-results.json`. Do not change grading in this PR.
2. **PR-01.** ADR-0006 and F-17 in `docs/features.json` and `docs/FEATURES.md`. Needs owner approval A-01.
3. **PR-02.** Characterization tests for L-01 to L-21.
4. Then PR-03 onward, in the order of plan section 12. Do not start PR-10 (onboarding UI) before PR-03 to PR-05 (profile fields, snapshot tables) exist.

Stop and ask if an approval in plan section 0.3 or a decision in section 13 is unanswered.
