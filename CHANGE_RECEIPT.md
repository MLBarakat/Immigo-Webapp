Feature ID: CategoryMastery (implied from test file)
Behavior fix: Added missing onClick handlers to category row buttons to toggle internal isExpanded state; moved count calculations to top level; removed unused debugging state
Files changed:
  - src/components/analytics/CategoryMastery.tsx
Tests added/updated: None (tests already existed, 1 was failing and now passes)
Red evidence (test failed before): "expands a row to show exact counts and collapses it again" - Unable to find element by [data-testid="mastery-details"], test clicked row and state didn't toggle
Green evidence (commands + result):
  - npx vitest run src/components/analytics/__tests__/CategoryMastery.test.tsx: 9/9 passed
  - npm run typecheck:test: passed
  - npm run lint: passed
Coverage delta: No coverage decrease (8/9 was already passing, 9/9 now passes)
Risk / rollback: Low risk - only added onClick handler and moved existing calculations; no API or schema changes
Docs updated: None needed (data-testid attributes were already added in previous work)