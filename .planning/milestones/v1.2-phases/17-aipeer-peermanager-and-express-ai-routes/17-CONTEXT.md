# Phase 17: AIPeer, PeerManager, and Express AI Routes - Context

**Gathered:** 2026-03-30
**Status:** Ready for planning

<domain>
## Phase Boundary

Build the server-side AI peer infrastructure in `packages/ai-peer` and `apps/server`:
- `AIPeer` class — server-side Y.js client connecting to Hocuspocus, sets awareness state, streams tokens into `Y.Map("ai-suggestions")` incrementally
- `PeerManager` — lazy per-room lifecycle with promise-keyed dedup, 30s idle teardown, destroy-while-streaming policy
- `POST /api/ai/suggest` HTTP route and `ai:suggest` Socket.io handler — both accept `{ projectId, prompt, fileKey }`, return `{ suggestionId }`, emit scoped `ai:status` events
- Update `ClientToServerEvents["ai:suggest"]` signature in `packages/shared/src/socket-events.ts`

No frontend components. No suggestion UI. No ChatSidebar. Those are Phase 18.

</domain>

<decisions>
## Implementation Decisions

### PeerManager Lifecycle — Edge Case 1: Destroy-While-Streaming
- **D-01:** If `destroy()` is called on a `AIPeer` while it is mid-stream (actively generating a suggestion), the peer must:
  1. Write the partial suggestion as-is to `Y.Map("ai-suggestions")` with `status: 'done'` (not discard it)
  2. Then disconnect the Y.js peer from Hocuspocus
  No abort of the generator — flush whatever tokens have arrived, then tear down.

### PeerManager Lifecycle — Edge Case 2: Idle-Room Teardown
- **D-02:** When the last non-AI human connection leaves a Hocuspocus room, PeerManager starts a **30-second grace period timer**. If no human reconnects within 30 seconds, the peer is destroyed. If a human reconnects before the timer fires, cancel the timer — the peer stays alive. This guards against page refresh churn.
- **D-03:** "Human connection" is determined by watching Hocuspocus awareness updates — filter out entries where `isAI: true`. When the filtered set drops to 0, start the timer.

### AIPeer → Hocuspocus Auth
- **D-04:** `AIPeer` authenticates to Hocuspocus using a **service JWT generated at server startup**. Use `jose`'s `SignJWT` (already a dependency in `apps/server`), sign with `AUTH_SECRET`, algorithm `HS256`, `sub: 'ai-service'`. No expiry needed (process-lifetime token). The token is generated once and reused for all `AIPeer` connections in that process.
- **D-05:** No changes to `hocuspocus.ts` `onAuthenticate` — the service JWT passes through the existing `jwtVerify` check like any user token. The `userId` context will be `'ai-service'`.

### Streaming Write Strategy
- **D-06:** AIPeer writes to `Y.Map("ai-suggestions")` **incrementally** as tokens arrive:
  1. On stream start: write the initial `AISuggestion` entry with `status: 'streaming'`, `code: ''`, `author`, `model`, `explanation: ''`, `fileKey`
  2. On each token: update the `code` field by appending the new token (read current value + append + write back, inside `ydoc.transact()`)
  3. On stream `done`: update `status` to `'done'`
  4. On error or destroy-while-streaming (D-01): write whatever `code` is accumulated, set `status: 'done'`
- **D-07:** Each `AISuggestion` entry is keyed by a `suggestionId` — use `crypto.randomUUID()`.
- **D-08:** The `explanation` field starts empty and stays empty in this phase. Phase 18 may populate it via `explainPrompt` — not in scope here.

### ai:suggest Signature Update
- **D-09:** Update `ClientToServerEvents["ai:suggest"]` in `packages/shared/src/socket-events.ts` from the current `(projectId: string, context: string) => void` to:
  ```ts
  'ai:suggest': (payload: { projectId: string; prompt: string; fileKey: string }) => void
  ```
  `fileKey` is **required** — every suggestion must target a specific file, even for general-style prompts.
- **D-10:** No other `socket-events.ts` changes in this phase — `ai:status` signature (`(projectId: string, status: 'thinking' | 'streaming' | 'done' | 'error') => void`) is already correct from Phase 15.

### Express + Socket.io Routes
- **D-11:** Add `POST /api/ai/suggest` to `apps/server/src/routes/ai.router.ts`. Accepts `{ projectId, prompt, fileKey }`, triggers the AI pipeline, returns `{ suggestionId }` immediately (fire-and-forget — the stream runs async). Emits `ai:status` events to the project Socket.io room.
- **D-12:** Add `ai:suggest` Socket.io handler in a new `registerAISocket` function (analogous to `registerSandboxSocket`). Same file structure pattern: `apps/server/src/ai-socket.ts`. Called from `express.ts`.
- **D-13:** `ai:status` events are emitted to `io.to(projectId)` — same room-scoping pattern as sandbox events. Order: `thinking` → `streaming` → `done` (or `error`).
- **D-14:** Both the HTTP route and Socket.io handler delegate to the same internal `triggerSuggestion(projectId, prompt, fileKey)` function to avoid duplication.

### Package Location
- **D-15:** `AIPeer` class lives in `packages/ai-peer/src/AIPeer.ts`. `PeerManager` lives in `packages/ai-peer/src/PeerManager.ts`. Both exported from `packages/ai-peer/src/index.ts` alongside existing Phase 16 exports.
- **D-16:** The Socket.io `io` instance must be passed to `PeerManager` (or `triggerSuggestion`) so it can emit `ai:status` events. Since `io` lives in `express.ts`, pass it as a constructor argument or function parameter — Claude's discretion on exact wiring.

### Claude's Discretion
- Whether `PeerManager` holds the `io` reference or whether `triggerSuggestion` receives it per-call
- Exact `AIPeer` constructor signature (options object vs positional args)
- Whether to create a `packages/ai-peer/src/peer/` subdirectory or keep files flat in `src/`
- Error handling granularity within `triggerSuggestion` (retry on `AIProviderError.retryable` or just emit `error` status)

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### AI Peer Package (Phase 16 outputs — read before touching)
- `packages/ai-peer/src/index.ts` — current exports: `AnthropicProvider`, `AIProviderError`, prompts
- `packages/ai-peer/src/providers/anthropic.ts` — `AnthropicProvider.generate()` AsyncGenerator interface
- `packages/ai-peer/package.json` — deps already installed: `@hocuspocus/provider`, `ws`, `yjs`, `@anthropic-ai/sdk`

### Shared Types
- `packages/shared/src/socket-events.ts` — `ClientToServerEvents["ai:suggest"]` to update; `ServerToClientEvents["ai:status"]` already correct
- `packages/shared/src/yjs-schema.ts` — `AISuggestion` shape (Phase 15 added `explanation?`, `author?`, `contextHash?`); `AwarenessState` interface (`{ name, color, isAI? }`)
- `packages/shared/src/ai-types.ts` — `AIModel` union

### Express Server
- `apps/server/src/express.ts` — `io` instance, `app.use('/api/ai', aiRouter)` already wired; add `registerAISocket(io, ...)` call here
- `apps/server/src/routes/ai.router.ts` — add `POST /api/ai/suggest` here
- `apps/server/src/sandbox-socket.ts` — pattern reference for `registerSandboxSocket` structure

### Hocuspocus Server
- `apps/server/src/hocuspocus.ts` — `onAuthenticate` uses `jwtVerify(token, AUTH_SECRET, {algorithms: ['HS256']})` — service JWT must match this exactly

### Requirements
- `.planning/REQUIREMENTS.md` §PEER-01 through PEER-04 — exact acceptance criteria

</canonical_refs>

<specifics>
## Specific Decisions

- Partial suggestions are saved (not discarded) when destroy-while-streaming fires
- 30-second grace period before idle-room peer teardown
- Service JWT: `jose` SignJWT, `sub: 'ai-service'`, `AUTH_SECRET`, HS256, no expiry
- Incremental Y.Doc writes — suggestion appears in panel immediately with live code updates
- `fileKey` is required in `ai:suggest` — no optional file targeting
- `suggestionId` = `crypto.randomUUID()`
- `ai-socket.ts` mirrors `sandbox-socket.ts` structure

</specifics>

<deferred>
## Deferred Ideas

- **Live in-code AI blocks** — user mentioned future revisions may add AI-controlled live code insertions directly in the editor (beyond the suggestion panel). Deferred to a future phase.
- `explanation` field population via `explainPrompt` — deferred to Phase 18
- Retry-on-rate-limit inside `triggerSuggestion` — Claude's discretion; not required by PEER-04

</deferred>

---

*Phase: 17-aipeer-peermanager-and-express-ai-routes*
*Context gathered: 2026-03-30*
