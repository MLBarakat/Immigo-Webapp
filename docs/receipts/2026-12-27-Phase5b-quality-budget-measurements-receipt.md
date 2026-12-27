# Receipt — Phase 5b quality-budget first measurements (§9.3, GAP-22)

**Date:** 2026-12-27
**Branch:** `dev` (local only; not pushed)
**Plan items:** §9.3 quality budgets, §9.4 exit criteria (first budget measurements recorded in a receipt)

## Feature ID

F-18, F-19 (test harness + measurement record; no product behavior change).

## Behavior change

None user-visible. Extends `tests/e2e/performance.spec.ts` with a measurement-only test that records CLS, INP, LCP, long-task total, app-shell JS, lazy voice assets, wasm, CSS and image weight on desktop, tablet and phone. No thresholds are asserted or committed (plan §9.3: thresholds wait for two weeks of measurements).

## Files changed

- `tests/e2e/performance.spec.ts` — new `Quality budgets (plan §9.3)` describe with one measurement test; resource classifier; JSON attachment and `QUALITY-BUDGET` log line.
- `docs/ui-spec/07-visual-qa.md` — first measurement table, repeat commands and limits.
- `docs/ui-spec/PROGRESS.md`, `docs/ui-spec/decisions/ui-decision-log.md`.

## Test added

`tests/e2e/performance.spec.ts` → `first measurements: CLS, INP, LCP, long tasks, JS and image weight on three device classes`. It asserts only that metrics are numeric/sane and that three device results exist; it does not enforce a performance threshold.

## Red evidence

Not applicable for a measurement-only test; the first attempt failed in `tests/e2e/global-setup.ts` because the preview build contained the hosted Supabase URL. Cause: the shell held a hosted `VITE_SUPABASE_URL`, which overrides `.env.e2e` in Vite. Rebuilding with `.env.e2e` sourced fixed it (no product code changed).

## Green evidence (commands + result)

```
set -a; . ./.env.e2e; set +a
npx vite build --mode e2e
npx vite preview --mode e2e --port 4173 --strictPort &
E2E_BASE_URL=http://localhost:4173 npx playwright test tests/e2e/performance.spec.ts \
  --project=chromium --workers=1 -g "first measurements"
```

Result: **1 passed (1.3m)**.

| Device (viewport) | LCP | CLS | INP | Long tasks | DCL / load |
|---|---|---|---|---|---|
| desktop 1440×900 | 1165 ms | 0.0293 | 184 ms | 1421 ms / 5 | 680 / 682 ms |
| tablet 768×1024 | 1362 ms | 0.0715 | 112 ms | 1185 ms / 5 | 935 / 936 ms |
| phone 390×844 | 1133 ms | 0.0001 | 152 ms | 1231 ms / 5 | 767 / 767 ms |

Resource weight (same on all three viewports): app shell JS **2,454,214 B**, voice JS **300 B**, wasm **12,940,929 B**, CSS **94,968 B**, images **135,614 B**, other **132,072 B**, total **15,758,097 B**.

## Conditions and limits

- Production preview build (`vite build --mode e2e`), local Supabase, seeded E2E user, Chromium headless on the local Windows machine, one cold load per viewport.
- INP measured from Event Timing entries after clicking the header notifications bell; `eventDurationsMs` recorded three entries per device.
- wasm bytes are the ONNX runtime loaded at startup and dominate the total; no voice model files were downloaded in this flow.
- One run on one machine is not a baseline. No threshold is committed.

## Risk / rollback

Low. Revert the commit; docs and test only.

## Docs updated

`docs/ui-spec/07-visual-qa.md`, `PROGRESS.md`, decision log, this receipt.

## Open items

- Repeat measurements over two weeks (and ideally in CI) before committing thresholds.
- Review why the ONNX runtime wasm (about 12.9 MB) loads on first workspace load before setting a voice-asset budget.
- No budget job runs in CI yet.
