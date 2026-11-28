# AUDIT-BANK-01 — 128-question civics bank vs. USCIS M-1778 (09/25)

| | |
|---|---|
| **Date** | 2026-11-28 |
| **Scope** | `amplify/functions/transcript/civics-bank.2020-128.json` (iteration 30) compared with the official *128 Civics Questions and Answers (2025 version)*, USCIS form **M-1778 (09/25)**, which applies to N-400s filed on or after 2025-10-20 |
| **Not in scope** | The 2008 bank (`civics-bank.2008-100.json`); recommended as the next audit |
| **Related** | PLAN-REC-01 decision D-07 (resolved by this audit) and new PR-00 |

## 1. Bottom line

The bank was built from the **2020 edition** of the list: every item carries `sourceVersion: "M-1778TXT-02-21"`. USCIS describes the 2025 test as the 2020 test "with some modifications", and those modifications matter here.

Against the 2025 edition:
- **4 items are missing official answers.** The app's own matcher rejects those answers today.
- **1 question has outdated wording.**
- **1 question is missing its 65/20 star.**
- **4 changeable officials are stored as fixed answers.**
- **The category structure is the 2008 one, not the 2025 one.**

Everything else, all remaining questions and answers, matches the official text.

## 2. Method

1. **Official text.** USCIS M-1778 (09/25), all 19 pages, transcribed into a structured file: number, question, star, official category, answers. The copy read was a re-hosted PDF whose header is the USCIS form ("M-1778 (09/25) … uscis.gov/citizenship"). The original is at `https://www.uscis.gov/sites/default/files/document/questions-and-answers/2025-Civics-Test-128-Questions-and-Answers.pdf`. A human should confirm the findings against that original (§6).
2. **Comparison.** Item by item: star, question text, category, and every acceptable answer. Text was compared **verbatim** after unifying quotes, spacing, case and final periods. USCIS's "(optional words)" notation was kept on both sides, because the bank stores answers verbatim; an earlier loose pass produced false alarms for exactly that reason.
3. **Grader probe.** For each official answer the bank lacks, the repository's **production** matcher (`turn/matching.ts`: `findBankMatch`, `isNearMiss`) was run against the bank's acceptable answers. This was done in a scratch copy; the temporary test was deleted. The full turn pipeline, which also calls Bedrock, was not run.

## 3. Findings

**Severity**
- **P0**: an officially correct answer is likely graded wrong.
- **P1**: wrong study content or a wrong question set for a group of learners.
- **P2**: text differs from the official list without changing grading.
- **P3**: the bank is more lenient than the official list.

| ID | Item | Finding | Evidence | Learner impact | Severity |
|---|---|---|---|---|---|
| AUD-01 | Q126 Name three national U.S. holidays | **"Juneteenth" missing** | matcher: `bankMatch = null`, `nearMiss = false` | A learner who names Juneteenth can be marked wrong | **P0** |
| AUD-02 | Q41 Name one power of the president | **"Appoints federal judges" missing** | matcher: null / false | Same | **P0** |
| AUD-03 | Q48 What are two Cabinet-level positions? | **8 official answers missing:** Secretary of War (Defense), Vice-President, Administrator of the EPA, Administrator of the Small Business Administration, Director of the CIA, Director of the Office of Management and Budget, Director of National Intelligence, United States Trade Representative. The bank has the older "Secretary of Defense" and "Vice President (of the United States)". | matcher: "Director of the CIA", "United States Trade Representative" and "Administrator of the Environmental Protection Agency" → null / false; "Secretary of War" and "Director of National Intelligence" → null, near-miss only | Several officially correct positions can be marked wrong | **P0** |
| AUD-04 | Q63 Amendments about who can vote | The official answer is "Any citizen can vote. **(Women and men can vote.)**". The bank has only "Any citizen can vote." | "Women and men can vote" → null / false | That official phrasing can be marked wrong | **P1** |
| AUD-05 | Q39 Vice President now | **Not starred.** The official 65/20 list is 2, 7, 12, 20, 30, 36, 38, **39**, 44, 52, 61, 66, 74, 78, 86, 94, 113, 115, 121, 126 (20 items); the bank has 19. | official text | 65/20 learners would never study a question they can be asked | **P1** |
| AUD-06 | Q97 | Question wording is the 2020 text. Official 2025: "What amendment says all persons born or naturalized in the United States, and subject to the jurisdiction thereof, are U.S. citizens?" Answer unchanged (14th Amendment). | official text | The app reads a question that differs from the test | **P2** |
| AUD-07 | Q30, Q38, Q39, Q57 (Speaker, President, Vice President, Chief Justice) | The official list defers to uscis.gov/citizenship/testupdates. The bank stores them as **static** answers ("Mike Johnson", "Donald Trump", "JD. Vance", "John Roberts"); "JD. Vance" is malformed. | bank `kind: static` | A wrong verdict the day an office changes. Current holders were **not** verified in this audit. | **P1** (process) |
| AUD-08 | Categories | The bank uses the **2008 category scheme**: 9 categories, including "Principles of American Democracy" and "Geography". The 2025 list has **8**: Principles of American Government 1–15, System of Government 16–62, Rights and Responsibilities 63–72, Colonial Period and Independence 73–89, 1800s 90–99, Recent American History and Other Important Historical Information 100–118, Symbols 119–124, Holidays 125–128. Misfiled: Q13–15 (bank: System), Q86–89 (bank: 1800s), Q117–118 (bank: Geography; official: Recent History), Q119–120 (bank: Geography; official: Symbols). Label-only difference: Q1–12. | official headings | Focus areas offer a category that doesn't exist; per-category progress and topic diversity count the wrong groups | **P1** |
| AUD-09 | Q20 | The bank also accepts "Approves the federal budget" (2020 wording); 2025 lists "Makes the federal budget", which the bank also has | official text | More lenient; study text may show the old wording | **P3** |
| AUD-10 | Q68 | The bank's variants are shorter than the official ones ("Be born in the United States" versus "…under the conditions set by the 14th Amendment"; "Derive citizenship" versus "…(under conditions set by Congress)") | official text | More lenient; acceptable for grading; show official text in study | **P3** |
| AUD-11 | Q120 | The bank splits the bracketed "Also acceptable…" note into separate answers | official text | None; this is correct handling | — |
| AUD-12 | Unverified | A secondary site reports that, on 2026-11-02, the USCIS *Check for Test Updates* page starred Q23 and not Q30/Q39, contradicting the printed list | secondary source only | Could change the 65/20 list if USCIS updated it online | needs human check |

## 4. Recommended fix: PR-00 (F-05 data change)

Civics grading is protected (F-05), and a grading change requires a benchmark run, so this is its own PR with owner approval.

1. **Update the bank to M-1778 (09/25):**
   - Q126 add "Juneteenth".
   - Q41 add "Appoints federal judges".
   - Q48 add the 8 official positions, keeping "Secretary of Defense" as a lenient synonym of "Secretary of War (Defense)".
   - Q63 add the official parenthetical phrasing.
   - Q39 set `asterisk: true`.
   - Q97 use the official question text.
   - Category ids per the official headings.
   - Set `source` and `sourceVersion` to M-1778 (09/25).
2. **Changeable officials:** move Q30, 38, 39 and 57 into the existing dynamic-answer mechanism (`civics-dynamic-answers.json`) with an "as of" date. Add a release checklist step to confirm them on uscis.gov/citizenship/testupdates, and fix the "JD. Vance" spelling.
3. **Categories in code:**
   - `src/constants/focusCategories.ts` currently claims the editions "differ only in a few labels". Give the 128-question version its own 8 official categories.
   - Decide how stored focus selections that include Geography map for that version (new D-15).
   - Re-state the topic-diversity rule, today "at least 7 of the 9 USCIS categories", for 8 categories (new D-14).
4. **Guard against regression:** add a conformance test against a checked-in data fixture of the official list (with provenance). It pins:
   - 128 items;
   - the exact 20-item star list;
   - the 8 category ranges;
   - every official answer present among each item's acceptable answers.
5. Run `npm run eval:civics` and record the benchmark in the change receipt.

## 5. Effect on PLAN-REC-01

- **D-07 is resolved:** the missing star is Q39. The engine's guard (refuse a 65/20 list unless it has exactly 20 items) stays as defense in depth.
- **PR-00** becomes the first PR of the plan, because the engine's category metrics and the 65/20 pool depend on it.
- **Category count is per version:** 9 for the 2008 list and 8 for the 128-question list.
- **New decisions:** D-14 (diversity targets for 8 categories), D-15 (mapping stored "Geography" focus), D-16 (keep or drop lenient non-official answers such as Q20's "Approves the federal budget").

## 6. What a human must still confirm

- The findings against the **uscis.gov original** PDF (this audit read a faithful re-hosted copy).
- AUD-12: whether the *Check for Test Updates* page changes the starred list.
- Current officeholders for Q30, 38, 39 and 57 on release day.
- An equivalent audit of the 2008 bank against the USCIS 100-question list.
