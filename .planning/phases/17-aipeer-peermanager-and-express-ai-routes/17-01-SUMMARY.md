---
phase: 17-aipeer-peermanager-and-express-ai-routes
plan: "01"
subsystem: ai-peer
tags: [ai-peer, yjs, hocuspocus, peer-manager, streaming]
dependency_graph:
  requires:
    - "packages/shared (YDOC_KEYS, AISuggestion, AI_PEER, PORTS)"
    - "packages/ai-peer/src/providers/anthropic.ts (AnthropicProvider)"
    - "packages/ai-peer/src/prompts.ts (generatePrompt)"
  provides:
    - "AIPeer: server-side Y.js peer connecting to Hocuspocus with streaming suggestion writes and accept/reject"
    - "PeerManager: promise-keyed lifecycle manager with 30s idle teardown"
    - "Updated ai:suggest event signature (payload object)"
    - "Extended AISuggestion.status union (streaming | done)"
  affects:
    - "Plan 17-02: Express routes + Socket.io handlers will import PeerManager and AIPeer"
tech_stack:
  added: []
  patterns:
    - "Promise-keyed dedup: store Promise<AIPeer> in Map to prevent concurrent creation races"
    - "Incremental Y.Doc transact writes: each token appends to code field inside ydoc.transact()"
    - "Destroy-while-streaming guard: _destroyed flag checked before each token write, partial code flushed to status=done on destroy"
key_files:
  created:
    - packages/ai-peer/src/AIPeer.ts
    - packages/ai-peer/src/PeerManager.ts
  modified:
    - packages/shared/src/socket-events.ts
    - packages/shared/src/yjs-schema.ts
    - packages/ai-peer/src/index.ts
decisions:
  - "AIPeer.connect() uses onSynced callback to set awareness state — guarantees Y.Doc is fully synced before marking AI as present"
  - "awareness null guard applied in onSynced — HocuspocusProvider.awareness is Awareness | null per TypeScript types"
  - "PeerManager.getOrCreate() returns existing Promise directly (not awaited peer) for dedup — concurrent callers race to same promise"
  - "watchAwareness() only starts idle timer when humanCount === 0 AND no timer already set — prevents timer duplication"
  - "destroyAll() awaits all peer promises before calling destroy() — handles in-flight connections during server shutdown"
metrics:
  duration: "126 seconds"
  completed_date: "2026-03-30"
  tasks_completed: 2
  files_modified: 5
---

# Phase 17 Plan 01: AIPeer + PeerManager + Shared Contract Updates Summary

**One-liner:** AIPeer server-side Y.js peer with HocuspocusProvider streaming writes and PeerManager promise-keyed lifecycle with 30s idle teardown.

## What Was Built

### Task 1: socket-events.ts, yjs-schema.ts, AIPeer class

**packages/shared/src/socket-events.ts** — Updated `ai:suggest` event in both `ClientToServerEvents` and `AISocketEvents` from `(projectId: string, context: string)` to `(payload: { projectId: string; prompt: string; fileKey: string })`.

**packages/shared/src/yjs-schema.ts** — Extended `AISuggestion.status` from `'pending' | 'accepted' | 'rejected'` to `'pending' | 'accepted' | 'rejected' | 'streaming' | 'done'`.

**packages/ai-peer/src/AIPeer.ts** — New class implementing:
- `AIPeer.connect(projectId, serviceJwt): Promise<AIPeer>` — creates `HocuspocusProviderWebsocket` + `HocuspocusProvider`, sets awareness state `{ name: 'iTECify AI', color: '#8b5cf6', isAI: true }` on sync
- `streamSuggestion(suggestionId, prompt, fileKey)` — writes `status: streaming` entry, streams tokens via `AnthropicProvider.generate()` accumulating code with `ydoc.transact()` per token, sets `status: done` on completion
- `acceptSuggestion(suggestionId)` — computes char offset from `suggestion.lineStart`, inserts code into Y.Text and updates status in single `ydoc.transact()`
- `rejectSuggestion(suggestionId)` — updates status to `rejected` in `ydoc.transact()`
- `destroy()` — flushes active streaming suggestion to `status: done`, calls `provider.destroy()` + `wsProvider.destroy()`

### Task 2: PeerManager + index.ts exports

**packages/ai-peer/src/PeerManager.ts** — New class implementing:
- `getOrCreate(projectId): Promise<AIPeer>` — promise-keyed dedup; if existing promise in map, returns it directly; otherwise creates new `AIPeer.connect()` promise, stores it, attaches `.catch()` cleanup and `.then()` for awareness monitoring
- `watchAwareness(projectId, peer)` — listens to awareness `change` events; starts 30s idle timer when `humanCount === 0`, cancels timer when humans reconnect
- `destroyPeer(projectId)` — awaits peer promise then calls `peer.destroy()` which handles destroy-while-streaming flush
- `destroyAll()` — clears all timers, awaits and destroys all peers

**packages/ai-peer/src/index.ts** — Added `export { AIPeer }` and `export { PeerManager }`.

## Verification

- `npx tsc --noEmit -p packages/shared/tsconfig.json` — PASS
- `npx tsc --noEmit -p packages/ai-peer/tsconfig.json` — PASS
- All plan verification grep checks passed

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] HocuspocusProvider.awareness null guard**
- **Found during:** Task 1 TypeScript compilation
- **Issue:** `provider.awareness` is typed `Awareness | null` in `@hocuspocus/provider`; plan spec called `provider.awareness.setLocalState()` directly without null check, causing TS18047 error
- **Fix:** Wrapped `setLocalState` call in `if (provider.awareness)` guard inside `onSynced` callback
- **Files modified:** `packages/ai-peer/src/AIPeer.ts`
- **Commit:** dccbbc3

## Known Stubs

None — this plan creates server-side logic only. No UI components, no hardcoded placeholder values.

## Self-Check: PASSED
