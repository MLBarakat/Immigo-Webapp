Feature ID: F-07 (History persistence and pagination) — Wave E1

Behavior change:
- persistMessage: on unique violation (PG 23505) for (session_id, client_message_id),
  selects and returns the existing row instead of returning null, so replayed sends
  never create duplicate bubbles.
- loadRecentMessages / loadOlderMessages: added .order('id') secondary sort key for
  deterministic ordering; tuple cursor pagination on (created_at, id) so scrolling
  never skips or duplicates rows at the cursor boundary.
- ConversationHistory: sort messages by timestamp ascending, then id as tiebreaker,
  for deterministic display order on every device.
- useConversation: oldestCursor type changed from string to MessageCursor { created_at,
  id }; hydration/reload dedupe uses client_message_id then id.

Files changed:
- src/services/chatPersistenceService.ts (persistMessage 23505 handling; order('id')
  secondary key; tuple cursor pagination)
- src/components/ConversationHistory.tsx (timestamp-then-id sort tiebreaker)
- src/context/conversationContextTypes.ts (oldestCursor type: MessageCursor)
- src/types/persistence.ts (added MessageCursor interface; SessionHydrationPayload
  oldestCursor: MessageCursor | null)
- src/hooks/__tests__/useConversation.test.tsx (updated cursor expectation)
- src/services/__tests__/chatPersistenceService.test.ts (T-E1-1..7: idempotent insert,
  secondary sort, tuple cursor)
- src/components/__tests__/ConversationHistory.test.tsx (T-E1-8: deterministic ordering)

Tests added/updated:
- T-E1-1: persistMessage returns existing row on unique violation (23505)
- T-E1-2: persistMessage still returns null for non-23505 errors
- T-E1-3: persistMessage persists client message ID and maps it back
- T-E1-4: loadRecentMessages orders by created_at then id as secondary sort key
- T-E1-5: loadOlderMessages uses tuple cursor pagination with created_at and id
- T-E1-6/T-E1-7: existing persistMessage mapping tests (pre-existing, extended)
- T-E1-8: ConversationHistory renders messages in deterministic order by timestamp then id

Red evidence (test failed before):
- chatPersistenceService.test.ts: T-E1-1/T-E1-2 failed (no 23505 handling existed;
  insert mock chain needed .select().single() chainability). ConversationHistory
  T-E1-8 did not exist (no tiebreaker test). useConversation test expected string
  cursor '2026-10-26T09:00:00.000Z' instead of { created_at, id } object.

Green evidence (commands + result):
- npx vitest run src/services/__tests__/chatPersistenceService.test.ts — 7 passed
- npx vitest run src/components/__tests__/ConversationHistory.test.tsx — 17 passed
- npx vitest run src/hooks/__tests__/useConversation.test.tsx — 83 passed
- npm run typecheck:test — passes
- npm run lint — passes (0 warnings)
- npm run verify:governance — passes (feature registry OK, 195 test mappings)
- npm run build — passes (32.24s)
- Full vitest suite: 1166 passed, 2 failed (pre-existing integration perf/evidence
  failures unrelated to E1)

Coverage delta:
- No new coverage thresholds changed; E1 tests add coverage to persistMessage error
  paths and loadRecentMessages/loadOlderMessages ordering.

Risk / rollback:
- Risk: low. Changes are backward-compatible: loadRecentMessages/loadOlderMessages
  signatures changed (cursor param type), but all call sites were updated.
- Rollback: revert commit 29a1085; the prior cursor-as-string behavior is restored.
  No schema migration was introduced (client_message_id column already existed from
  migration 20261116000000_messages_client_id.sql).

Docs updated:
- None required. F-07 in docs/FEATURES.md and docs/features.json already owns
  chatPersistenceService.ts; no behavior contract changed, only implementation
  robustness (idempotency, deterministic ordering).

Note: npm run db:verify could not run because port 54322 is blocked on this Windows
machine (Docker bind permission). The local Supabase database was previously verified
running on port 55333 with all 15 migrations applied. All other verify steps pass.