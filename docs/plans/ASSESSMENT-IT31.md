# Assessment of iteration 31 against PLAN-REC-01 (rev 1.1)

Assessed 2026-11-28 from the uploaded archive and the USCIS 2025 Civics Test Study Guide (M-1175, PDF).

## 1. Verdict

1. **Onboarding v2 is not implemented.** Only PR-00 (question-bank correction) was done.
2. **PR-00 is good work.** The bank matches the official 2025 list. Types, lint, governance and 874 tests pass.
3. **The design references in the repo are corrupted.** File names and contents are shifted, and two key images are missing. This is the likely reason the onboarding was not built correctly.

## 2. Plan status

| Step | Status | Evidence |
|---|---|---|
| PR-00 bank correction | Done | bank, fixture, conformance test, focus/diversity changes |
| PR-01 governance: F-17, ADR-0006 | Not done | feature registry still lists 16 features; no ADR-0006 |
| PR-02 characterization tests | Not done | the only new test file is `bank-conformance.test.ts` |
| PR-03 to PR-05 migrations M1 to M4 | Not done | no migration after `20261123000000` |
| PR-06 to PR-09 engine, Lambda | Not done | no `shared/recommendation`, no `recommendation` Lambda |
| PR-10, PR-11 onboarding | Not done | see section 3 |
| PR-12 to PR-18 | Not done | |

## 3. Onboarding checks

- `src/components/WelcomeModal.tsx` is byte-identical to iteration 30 and has `totalSteps = 2`.
- Rendered at 390x852 from iteration 31: "STEP 1 OF 2", then "STEP 2 OF 2", with the old cards and the "Default" badge (see `onboarding-current-vs-agreed.png`).
- Zero hits for `learning_motivation`, `interview_timeframe`, `self_rated_civics`, `spoken_english_level`, `n400_filing_window`, `age_residency_exception`, `recommendation_events`, `learner_progress_snapshots`, `computePlan`, `RecommendationPlan`, `onboarding.goal`, `RECOMMENDATION_ENGINE_MODE`, `POST /recommendations`.
- No `src/components/onboarding`, `src/assets/onboarding`, `amplify/functions/shared/recommendation`, `amplify/functions/recommendation`, `eval/recommendation`.
- F-04 invariant 1 still says onboarding is exactly two steps.

## 4. Corrupted design references

Folder: `docs/plans/assets/PLAN-REC-01/`. Contents were identified by SHA-256 (text files) and pixel size (images).

| File name in repo | What it really is |
|---|---|
| `V4/1-onboarding-flow.png` | CSS text file (`base.css`) |
| `V4/2-learning-goal-states.png` | HTML file (`onb.html`) |
| `V4/3-icon-inventory.png` | the onboarding **flow** board |
| `V4/base.css` | SVG (`logo_icon.svg`) |
| `V4/onb.html` | PNG (`wave.png`) |
| `V4/wave.png` | PNG (`hero_trim.png`) |
| `V4/hero_trim.png` | text (`README.txt`) |
| `V2/2-font-size-setting.png` | the final-screens board |
| `V2/3-art-cropping.png` | the font-size board |
| `README.txt` | the art-cropping board (924 KB PNG) |

Never arrived: the Learning Goal states board and the real icon inventory. The agent therefore had no picture of Step 2 or of the 31 icons.

**Fix:** replace the folder with `design-references-PLAN-REC-01.zip` (delete the old folder first because `V2` and `v2` collide on Mac and Windows), then run `sha256sum -c SHA256SUMS` and `file v4/*.png v2/*.png`.

## 5. PR-00 quality

Strengths
- 128 items; question wording identical to the guide for 128 of 128; star list is exactly 2, 7, 12, 20, 30, 36, 38, 39, 44, 52, 61, 66, 74, 78, 86, 94, 113, 115, 121, 126.
- The 8 official categories and ranges match (1-15, 16-62, 63-72, 73-89, 90-99, 100-118, 119-124, 125-128).
- Added official answers: Juneteenth (Q126), Appoints federal judges (Q41), 8 Cabinet-level positions (Q48), official voting phrasing (Q63).
- Q39 starred; Q97 wording corrected; Q30/38/39/57 resolve through the dynamic-answer file.
- Decisions implemented: 6 of 8 topic categories (D-14); stored "Geography" maps to Symbols plus Recent History for the 128-question test (D-15); lenient answers kept for grading and Study shows official wording (D-16).
- 8 new benchmark cases; 7-test conformance suite.
- `tsc`, `eslint`, `typecheck:test` and `verify:governance` pass; Vitest 874 passed, 18 skipped.
- Two suites (`migrations`, `mockExamReviewDecision`) failed only with `ECONNREFUSED 127.0.0.1:54322` (no local Supabase). Not run.

Defects
- **D1 (P2) Provenance.** `civics-bank.2020-128.json` `source` says "retrieved 2026-11-28 from uscis.gov". The data came from a re-hosted copy transcribed during AUDIT-BANK-01. The fixture's provenance still says "confirm against the uscis.gov original before merging". Both should state the real sources (see section 6).
- **D2 (P3) Unrelated churn.** Root `package-lock.json` changed (38 lines) and `amplify/functions/package-lock.json` was added. Neither is related to the task.
- **D3 (P3) Stray file.** `docs/plans/assets/PLAN-REC-01/README.txt` is a PNG.
- **D4 (P2) Test gap.** The conformance test checks verbatim official strings only, so it can't catch natural variants (optional words dropped).

## 6. Question bank accuracy

Method
1. Extracted the guide's index (pages 77 to 87) column by column: 128 items, 20 starred.
2. Cross-checked that parse against the official M-1778 (09/25) text transcribed earlier: identical for 126 of 128. Q68 and Q80 differ because of textbook wording (Q68 "Ammendment" and "under the conditions set by Congress"; Q80 Yorktown split into two bullets). The bank follows M-1778.
3. Compared the bank with the guide item by item.
4. Fed 518 official answer variants into the production matcher.

Results
- Wording differences: 0. Star differences: 0. Category differences: 0.
- Guide answer strings not stored verbatim: 5, all explained (Q68 x2, Q80 x2 textbook wording; Q120 bracket note stored as separate answers).
- Bank-only answers: 11, all lenient or shortened forms (Q20 "Approves the federal budget"; Q48 "Secretary of Defense" and "Vice President (of the United States)"; Q63 short form; Q68 shorter forms; Q80 combined form; Q120 split alternates). None contradicts the official list.
- **Conclusion: the bank content is accurate to the official 2025 list.**

Matcher probe (`matcher-probe-results.json`)
- Iteration 30: 35 of 518 variants rejected. Iteration 31: 24 rejected. 11 fixed (Q41, Q48, Q126), none newly broken.
- The 24 remaining are variants with optional words dropped, for example "Six years" (Q22), "Two years" (Q25), "Four years" (Q36), "Defend the Constitution" (Q67), "Saved the Union" (Q94). This is pre-existing.
- Impact is probably small: `turn-policy.ts` accepts a "correct" verdict when the AI names a bank answer exactly. Not confirmed end to end (Bedrock not run).
- Recommendation: add optional-word expansion to the matcher as a separate F-05 change with a benchmark run.

Changeable officials
- `civics-dynamic-answers.json`: asOf 2026-11-28, `verificationStatus: "initial-draft"`.
- President, Vice President, Chief Justice and Speaker agree with USCIS's Check for Test Updates page as returned in search results.
- Bare surnames ("Trump", "Vance", "Johnson", "Roberts") match. Title forms ("President Trump", "Chief Justice Roberts") do not match deterministically. This is pre-existing.
- The Speaker answer may change when the new Congress convenes in January 2027.

AUD-12 (secondary site claimed the live USCIS page stars Q23 and not Q30/Q39): unverified. The USCIS page as returned in search numbers items in the 2008 scheme, and both official publications give the 20-star list used here.

## 7. Not verified

Git history and the agent's change receipts; the two database integration suites; end-to-end grading with Bedrock; the original uscis.gov PDF itself.
