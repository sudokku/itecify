# Project Research Summary

**Project:** iTECify v1.2 — AI Peer Integration
**Domain:** Real-time collaborative AI-powered coding sandbox — AI peer milestone (Dev 3)
**Researched:** 2026-03-29
**Confidence:** HIGH

## Executive Summary

iTECify v1.2 introduces a first-class AI peer that participates in the shared Hocuspocus Y.Doc as a named collaborator — not as a REST endpoint or a database writer. The AI connects to port 3001 as a Y.js client using `@hocuspocus/provider`'s `HocuspocusProviderWebsocket` (with a Node.js `ws` polyfill), writes structured `AISuggestion` objects into `Y.Map("ai-suggestions")`, and sets awareness state so it appears in the editor's presence bar with an `isAI: true` marker. All human clients observe the map update in real time via CRDT sync — no polling, no separate push mechanism. Inference is provided by Claude via `@anthropic-ai/sdk` (primary) with Ollama as a local fallback, both exposing the same `AsyncGenerator<string>` interface. Frontend state is managed by Zustand 5 (React 19 compatible, no SSR conflicts when `persist` is avoided).

The recommended build order is strictly dependency-driven: shared contract extensions first, then the AI provider layer, then the `AIPeer`/`PeerManager` coordination layer, then Express routes, then frontend hooks, then UI components, and finally the standalone test page as end-to-end validation. This order is non-negotiable because every downstream layer depends on the contracts defined in `packages/shared`. The most complex integration point is the suggestion accept flow, which must write to both `Y.Map("files")` (a `Y.Text` mutation) and `Y.Map("ai-suggestions")` (a status update) inside a single `ydoc.transact()` call to prevent intermediate state from being broadcast to all peers.

The highest-risk pitfalls are all silent failures: the `HocuspocusProviderWebsocket` URL being ignored if placed on the wrong constructor, Claude mid-stream errors not surfacing as thrown exceptions without explicit re-throw, and Ollama NDJSON chunk boundaries causing `SyntaxError` on partial JSON lines. All three can be prevented in the initial implementation with disciplined patterns documented in PITFALLS.md. The `contextHash` validation for the Y.Text accept race is the one item that can be deferred to M2 — but the `transact()` wrapper is mandatory from the first commit.

---

## Key Findings

### Recommended Stack

The v1.1 baseline stack is already installed and working. v1.2 adds exactly five new runtime packages and one dev package. All new AI logic lives in `packages/ai-peer`; the Express server imports it as a workspace dep without needing new runtime packages of its own.

**New packages — `packages/ai-peer`:**
- `@anthropic-ai/sdk@^0.80.0` — Claude API streaming client; ships its own TypeScript declarations; use `messages.stream()` for event-driven streaming with `finalMessage()` and abort support
- `y-websocket@^3.0.0` — server-side Y.js WebSocket client (v3 client only; bundled server was removed); use with `ws` polyfill for Node.js
- `ws@^8.18.0` — Node.js WebSocket polyfill required by `HocuspocusProviderWebsocket`
- `ollama@^0.6.3` — official Ollama JS client; handles NDJSON line splitting internally; eliminates the need for a manual line-accumulation buffer
- `@types/ws@^8.18.1` (dev) — TypeScript declarations for ws@8.x

**New packages — `apps/web`:**
- `zustand@^5.0.0` — chat message store; zero-boilerplate; no Provider wrapper; only subscribed components re-render on token append; React 19 compatible (v5.0.12 satisfies `react@>=18.0.0`)

**Critical version constraints:**
- `yjs` must remain a singleton enforced by root `overrides.yjs`; declare as `peerDependency` in `packages/ai-peer`, do not reinstall
- Model ID: use `claude-sonnet-4-6` (current alias); `claude-sonnet-4-20250514` is a valid legacy fallback — both must be accepted by `AIModel` type
- `@hocuspocus/provider` is browser-only and must NOT be imported in `packages/ai-peer` for the peer connection; use `y-websocket` or `HocuspocusProviderWebsocket` from `@hocuspocus/provider` with the `WebSocketPolyfill` option on the socket constructor

### Expected Features

**Must have — table stakes for v1.2:**
- Server-side Y.js peer connecting to Hocuspocus room; appears in presence bar as "iTECify AI" with `isAI: true` awareness state (set in `onConnect`, not constructor)
- Claude API streaming via `@anthropic-ai/sdk` — `messages.stream()`, event-driven, with abort support
- Ollama streaming fallback with pre-flight availability check (2s timeout on `GET /api/tags`)
- Automatic Claude → Ollama → error fallback chain (429/529 trigger Ollama; both unavailable surfaces error state)
- `PeerManager`: lazy per-room `AIPeer` lifecycle using promise-keyed map to prevent duplicate peer race
- Three prompt templates: generate, fix, explain — bounded context window (8000 char hard cap)
- `SuggestionPanel`: Y.Map observer rendering accept/reject cards with Monaco-colorized code previews
- Accept action: `ydoc.transact()` writing suggestion code to target `Y.Text` + status update atomically
- `ChatSidebar`: Zustand-backed streaming token display, abort button, code block rendering
- `ModelSelector`: provider status badges, 30s polling of `GET /api/ai/status`
- Express routes: `GET /api/ai/status`, `POST /api/ai/suggest`, Socket.io `ai:suggest` handler (room-scoped)
- Schema contract extensions: `AISuggestion.explanation?`, `AISuggestion.author?`, `AwarenessState` type, `AIModel` with `claude-sonnet-4-6` and `claude-sonnet-4-20250514`
- `/ai-test` standalone HTML test page (mirrors Dev 2's `/sandbox-test` pattern)

**Should have — differentiators:**
- Active file context injected into chat system prompt (reads `Y.Map("files").get(activeFile)`)
- Fix prompt pre-populated from `sandbox:error` Socket.io event
- Automatic model downgrade toast notification (shadcn/ui `sonner`)
- AI "thinking" awareness broadcast (`isThinking: true` in awareness state)
- Latency indicator: time-to-first-token per provider tracked in Zustand

**Defer to v2+:**
- Inline diff view (red/green hunks like Cursor/Copilot) — requires Monaco diff editor without breaking y-monaco binding
- Per-hunk accept/reject
- Chat history persistence (Y.Doc or PostgreSQL)
- Inline code application from chat responses
- Multi-provider support (OpenAI, Gemini)
- Push-based provider availability (vs polling)
- Voice input; cross-session memory

### Architecture Approach

The AI peer integration is additive on top of a frozen two-server architecture. All new server code lives under `apps/server/src/ai/` and `packages/ai-peer/src/`. The only change to Dev 2's `express.ts` is three additive lines: one import, one `PeerManager` instantiation, one `app.use()` mount. The AI panel UI replaces a single placeholder `div` in `EditorShell.tsx` (lines 254-259). The critical architectural distinction: suggestions travel through the CRDT layer (port 3001) for persistence and real-time delivery; transient status signals (`ai:status`: thinking/streaming/done/error) travel through Socket.io (port 3002). These two paths must never be conflated.

**Major components (in build order):**
1. `packages/shared` — contract extensions; blocks all other work
2. `AnthropicProvider` + `OllamaProvider` (`apps/server/src/ai/providers/`) — pure inference; no project dependencies beyond shared types
3. `AIService` (`apps/server/src/ai/service.ts`) — fallback orchestration; depends on providers
4. `AIPeer` (`packages/ai-peer/src/peer.ts`) — server-side Y.js peer; writes to `Y.Map("ai-suggestions")`
5. `PeerManager` (`apps/server/src/ai/peer-manager.ts`) — promise-keyed lazy lifecycle; coordinates AIPeer + AIService
6. `routes.ts` (`apps/server/src/ai/routes.ts`) — Express Router + Socket.io `ai:suggest` handler
7. `express.ts` mount — 3 additive lines; depends on routes.ts
8. `useAISuggestions` + `useAISocket` hooks (`apps/web/src/lib/ai/`)
9. `ModelSelector` → `SuggestionPanel` → `ChatSidebar` (in ascending complexity order)
10. `EditorShell.tsx` placeholder replacement — final prop wiring
11. `/ai-test` HTML test page — end-to-end validation; written last

### Critical Pitfalls

**Critical — must be correct in the first commit of each affected phase:**

1. **`HocuspocusProviderWebsocket` URL placement (Pitfall 1)** — The `url` and `WebSocketPolyfill` must be on `HocuspocusProviderWebsocket`, not on `HocuspocusProvider`. Placing them on the provider is silently ignored (confirmed in ueberdosis/hocuspocus#582). Log the resolved URL in `onConnect` to verify. Wrong URL causes AIPeer to write to an in-memory doc no client observes — no error is thrown.

2. **Claude mid-stream error propagation (Pitfall 3)** — Anthropic returns HTTP 200 for all streams that start. Errors after the first token arrive as thrown exceptions from the `for await` loop — never catch-and-swallow. Re-throw to the fallback layer. Read `retry-after` header on 429. Write `status: 'error'` to `Y.Map("ai-suggestions")` on failure — never leave entries in `'pending'` permanently.

3. **Ollama NDJSON chunk boundaries (Pitfall 4)** — Raw `fetch` chunks are not guaranteed to be complete JSON lines. The `ollama` npm package handles line splitting correctly — use it. If using raw fetch, implement a line-accumulation buffer. Catch ECONNREFUSED on startup; set `AIProviderStatus: 'unavailable'` without throwing to the process.

4. **Y.Text accept/apply race + transact (Pitfall 5)** — Line numbers in `AISuggestion` are stale by the time a user clicks accept. Re-read `ytext.toString()` at apply time; compute character offset from current document state. Always wrap delete + insert in `ydoc.transact(…, 'ai-peer')`. `contextHash` stale-region detection is recommended for M2.

5. **`ai:status` room scoping (Pitfall 6)** — Always emit via `io.to('project:' + projectId).emit(...)` after explicit `socket.join(room)`. Using `socket.emit(...)` scopes the event to the requesting client only, leaving all collaborators blind to AI status.

**Moderate — address before shipping:**

6. **AIPeer ghost awareness on destroy (Pitfall 2)** — Destroy sequence is mandatory: `awareness.setLocalState(null)` → `abortController.abort()` → `provider.destroy()`. Out-of-order destroy leaves ghost presence avatars for 30 seconds and may write to a destroyed doc.

7. **PeerManager duplicate peer race (Pitfall 11)** — Use `Map<string, Promise<AIPeer>>`, not `Map<string, AIPeer>`. Concurrent `ai:suggest` events before the first peer connects must await the same promise.

8. **Zustand `persist` + Next.js hydration (Pitfall 8)** — The chat store must NOT use `persist` middleware. Chat is session-ephemeral by design. Adding `persist` causes React 19 hydration mismatch in App Router. Document as a hard constraint in the ChatSidebar phase spec.

9. **SSE response buffering in production (Pitfall 7)** — Set `X-Accel-Buffering: no` header and call `res.flushHeaders()` before first write. Do not apply Express `compression()` middleware to SSE routes.

---

## Implications for Roadmap

Based on combined research, 11 implementation phases are suggested. Phase 1 is a hard gate — nothing compiles without it.

### Phase 1: Shared Contract Extensions
**Rationale:** Every component — server and frontend — imports from `@itecify/shared`. This is the single hardest blocking dependency identified across all four research files.
**Delivers:** Updated `AISuggestion` (adds `explanation?`, `author?`, `contextHash?`), updated `AIModel` (adds `claude-sonnet-4-6`, `claude-sonnet-4-20250514`), new `AwarenessState` interface in `yjs-schema.ts`.
**Avoids:** Pitfall 14 (stale model values in SQLite causing switch exhaustion), Pitfall 9 (inconsistent `isAI` handling), downstream compilation failures.
**Research flag:** Standard TypeScript extension — no additional research needed.

### Phase 2: Package Installation
**Rationale:** All new packages must be installed before any implementation can compile.
**Delivers:** Five packages installed in `packages/ai-peer`; `zustand` in `apps/web`; `@itecify/ai-peer: "*"` added to `apps/server/package.json`.
**Avoids:** yjs singleton violation (declare `yjs` as peerDep, not prod dep in `packages/ai-peer`).
**Research flag:** Fully specified in STACK.md — no research needed.

### Phase 3: AI Provider Layer (Claude + Ollama + AIService)
**Rationale:** Providers depend only on npm packages and Phase 1 contracts. Building them first isolates inference complexity from Y.js and Express plumbing.
**Delivers:** `AnthropicProvider` (event-driven streaming, error re-throw with retry-after), `OllamaProvider` (NDJSON streaming via `ollama` npm package, ECONNREFUSED startup probe), shared `AsyncGenerator<string>` interface, `AIService` fallback orchestrator.
**Avoids:** Pitfall 3 (Claude mid-stream error swallowing), Pitfall 4 (Ollama chunk boundaries), Pitfall 12 (AbortController listener leak — `try/finally` required on every code path).
**Research flag:** Both SDKs have verified official streaming docs. No additional research needed.

### Phase 4: AIPeer Class
**Rationale:** Pure server-side Y.js client. Depends on Phase 1 types and Phase 2 packages only. Isolating it here keeps PeerManager clean.
**Delivers:** `packages/ai-peer/src/peer.ts` — `AIPeer` with `HocuspocusProviderWebsocket` + `ws` polyfill; `writeSuggestion()`; `destroy()` in correct sequence; awareness state set in `onConnect`.
**Avoids:** Pitfall 1 (URL on wrong constructor), Pitfall 2 (ghost awareness on destroy), Pitfall 9 (awareness set before connect).
**Research flag:** Well-documented via Hocuspocus issue #582. No additional research needed — but log the resolved URL in `onConnect` as a mandatory sanity check.

### Phase 5: PeerManager
**Rationale:** Coordinates AIPeer lifecycle and AIService calls. Depends on Phases 3 and 4. Must be complete before any Express route can use it.
**Delivers:** Promise-keyed `Map<string, Promise<AIPeer>>`, `getOrCreate()`, `destroy()`, `handleSuggest()` (calls AIService → AIPeer.writeSuggestion), in-flight stream abort on room-empty.
**Avoids:** Pitfall 11 (duplicate peer race), Pitfall 10 (mid-stream abandonment — abort on room empty, write `status: 'error'` to Y.Map).
**Research flag:** No established reference implementation for lazy-initialized AI peer lifecycle. The promise-map pattern is mandatory. Edge cases (peer disconnects while stream in-flight) need explicit spec work.

### Phase 6: Express AI Routes + Socket.io Handler
**Rationale:** Mounts the AI layer on existing infrastructure with minimal surface changes (3 additive lines in `express.ts`).
**Delivers:** `createAIRouter(io, peerManager)` factory; `GET /api/ai/status`; `POST /api/ai/suggest`; `ai:suggest` Socket.io handler with room-scoped broadcasts; SSE headers with `X-Accel-Buffering: no`; Socket.io async handler wrapped in try/catch.
**Avoids:** Pitfall 6 (room-scoped broadcast — `io.to(room).emit`, not `socket.emit`), Pitfall 7 (SSE buffering), Pitfall 15 (async Socket.io handler crash).
**Research flag:** Directly mirrors `sandbox-socket.ts` factory-by-injection pattern. No research needed.

### Phase 7: Frontend Hooks
**Rationale:** Thin hooks bridging Y.Doc and Socket.io to React components. No visual output yet — but Phases 8-10 depend on them.
**Delivers:** `useAISuggestions(ydoc)` — typed `AISuggestion[]` from Y.Map observer; `useAISocket()` — `ai:suggest` emit and `ai:status` subscription.
**Research flag:** Direct parallel to existing `useYjsProvider.ts` pattern. No research needed.

### Phase 8: ModelSelector Component
**Rationale:** Lowest-complexity frontend component. Validates the Zustand store before higher-complexity components share it.
**Delivers:** `ModelSelector.tsx` — provider status badges, 30s polling, `selectedModel` in Zustand store (no `persist` middleware).
**Avoids:** Pitfall 8 (document no `persist` as a hard constraint for all stores).
**Research flag:** Standard polling pattern with established shadcn/ui `Select` component. No research needed.

### Phase 9: SuggestionPanel Component
**Rationale:** Medium-high complexity. The accept action is the highest-risk interaction in the milestone — isolate it in its own phase for focused review.
**Delivers:** `SuggestionPanel.tsx` — Y.Map observer, accept/reject cards, Monaco `editor.colorize()` syntax preview, accept flow with mandatory `ydoc.transact()`, reject flow.
**Avoids:** Pitfall 5 (re-read offset at apply time; mandatory transact wrapper from first commit).
**Research flag:** The line-to-character-offset calculation in a live Y.Text document is novel. A focused spike or unit test (simple Y.Doc with two concurrent edits) is recommended before the full implementation.

### Phase 10: ChatSidebar Component
**Rationale:** Medium complexity. Depends on Phase 7 hooks, Phase 8 Zustand store, and Phase 3 streaming infrastructure.
**Delivers:** `ChatSidebar.tsx` — streaming token display via Zustand `appendToken`, abort button via Socket.io, code block rendering, auto-scroll (near-bottom only), active file context injection.
**Avoids:** Pitfall 8 (no `persist` on chat store), partial markdown buffering (buffer until closing fence is received).
**Research flag:** Streaming UI patterns are well-documented. No research needed.

### Phase 11: EditorShell Integration + `/ai-test` Test Page
**Rationale:** Final wiring and end-to-end validation. Replace the EditorShell placeholder div, then write the test page as integration confirmation before declaring the milestone complete.
**Delivers:** EditorShell placeholder replaced with AI panel composition; `ai-test.html` at `GET /ai-test` — Socket.io trigger, live Y.Map display, `ai:status` log, provider status.
**Avoids:** Anti-Pattern 3 from ARCHITECTURE.md (AIPeer is an external ws://localhost:3001 client; no shared in-process state with Hocuspocus).
**Research flag:** Direct parallel to Dev 2's `/sandbox-test`. No research needed.

### Phase Ordering Rationale

- Phases 1-2 are hard gates: nothing compiles without them.
- Phases 3-5 follow strict dependency order and cannot be parallelized.
- Phases 7-10 (frontend) can be developed in parallel with Phases 4-6 (server) by a second developer once Phase 1 is complete.
- Within frontend phases, ascending complexity order (ModelSelector → SuggestionPanel → ChatSidebar) validates the shared Zustand store incrementally.
- Phase 11 is always last — it is the integration test, not an implementation phase.

### Research Flags

Phases needing deeper research or spike work during planning:
- **Phase 5 (PeerManager):** No open-source reference for lazy-initialized Y.js AI peer lifecycle. Edge cases around destroy-while-streaming require explicit spec before coding.
- **Phase 9 (SuggestionPanel accept):** The line-to-character-offset mapping in a live collaborative document is niche. A spike with a simple Y.Doc unit test is recommended.

Phases with well-established patterns (no additional research needed):
- **Phases 1-2:** Additive TypeScript + npm install.
- **Phase 3:** Both SDKs have verified official streaming docs.
- **Phases 6, 7, 11:** Mirror existing patterns in the codebase (`sandbox-socket.ts`, `useYjsProvider.ts`, `/sandbox-test`).
- **Phase 8:** Standard shadcn/ui polling pattern.

### Blocking Decisions (Must Be Made Before Implementation Starts)

The following decisions cannot be deferred past Phase 1:

1. **`AwarenessState` type shape** — Is `isAI` on the `user` sub-object (`user.isAI`) or top-level? This determines both what `AIPeer` sets and what the presence bar reads. Must be agreed before Phase 4 and Phase 9.
2. **`AISuggestion.contextHash` inclusion** — Include as an optional field in Phase 1 (recommended) or defer to M2 (accepted). Deferring means a Y.Doc schema migration later.
3. **AI service account JWT** — Decide sub claim convention (`ai-service`), token lifetime (24h recommended), and which env var carries the secret (`AI_PEER_SECRET`) before Phase 4. The `onAuthenticate` hook in `hocuspocus.ts` must accept it.
4. **Hocuspocus room URL format** — Confirm with Dev 1 that the room name is literally the `projectId` string (no prefix/suffix). PeerManager connects to `ws://localhost:3001/[projectId]` — any mismatch silently joins the wrong room.
5. **Chat store ephemerality** — Confirm chat messages are session-ephemeral (no `persist`). If M2 wants persistence, the store shape should accommodate it now.

---

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | All versions verified against live npm registry and official docs (2026-03-29). Minor discrepancy between STACK.md and ARCHITECTURE.md on `@hocuspocus/provider` vs `y-websocket` for the AIPeer connection — resolved in favor of `HocuspocusProviderWebsocket` from `@hocuspocus/provider` (the Node.js-safe API in v3). |
| Features | HIGH (streaming/chat); MEDIUM (AI-as-peer UX) | Official SDK docs verified for streaming. The Y.js server-side peer pattern is niche — no widely-cited reference implementation exists. |
| Architecture | HIGH | Based on direct codebase inspection of actual Dev 1/Dev 2 deliverables. Component boundaries and build order verified against real files, not assumptions. |
| Pitfalls | HIGH | All critical/moderate pitfalls verified against GitHub issues, official API docs, and Yjs docs. Multiple independent confirmations for Ollama NDJSON and Zustand hydration pitfalls. |

**Overall confidence:** HIGH

### Gaps to Address

- **`@hocuspocus/provider` vs `y-websocket` for server-side peer:** STACK.md recommends `y-websocket` + `ws`; ARCHITECTURE.md uses `HocuspocusProviderWebsocket` from `@hocuspocus/provider`. The correct answer is `HocuspocusProviderWebsocket` with `WebSocketPolyfill: ws` — it is Node.js safe in v3+ and integrates more cleanly with the existing `@hocuspocus/server`. The Phase 4 spec must state this explicitly to avoid confusion.
- **`contextHash` implementation** — Research mentions the concept (short hash of target region at suggestion-creation time) but does not specify the hash function or field length. Phase 9 spec should decide: first 64 chars of target region, full line-range content hash, or a line-count sentinel.
- **Sandbox error → AI fix auto-trigger** — Described as a differentiator but the coordination point (frontend wiring vs server-side `sandbox:error` listener in Express) is not specified. Phase 6 spec should decide.

---

## Sources

### Primary (HIGH confidence)
- `@anthropic-ai/sdk` package.json + helpers.md (GitHub) — streaming API surface, `messages.stream()`, `finalMessage()`, abort, mid-stream error behavior
- Anthropic Models Overview (platform.claude.com) — `claude-sonnet-4-6` current; `claude-sonnet-4-20250514` legacy
- Anthropic API Errors docs — mid-stream error SSE behavior, `retry-after` header
- Anthropic Rate Limits docs — Tier 1 limits (50 RPM for Sonnet 4.x)
- y-websocket GitHub README + releases — v3.0.0 client API, ws polyfill, awareness API
- ueberdosis/hocuspocus#582 — `HocuspocusProviderWebsocket` replaces `WebsocketPolyfill` option
- ollama-js GitHub releases — v0.6.3; official NDJSON streaming
- zustand npm + GitHub — v5.0.12; React 19 peer dep; `persist` + SSR behavior
- Yjs Awareness Docs — 30-second timeout, `setLocalState(null)` cleanup
- Socket.io Rooms docs — `join()` + room broadcast pattern
- Codebase direct inspection: `express.ts`, `hocuspocus.ts`, `sandbox-socket.ts`, `EditorShell.tsx`, `useYjsProvider.ts`, `socket-events.ts`, `yjs-schema.ts`, `constants.ts`, `ai-types.ts`

### Secondary (MEDIUM confidence)
- Ollama NDJSON issues (oh-my-opencode#1120, #1124) — chunk boundary split behavior confirmed by community
- Zustand persist + Next.js hydration issues (#1377, #1382) — multiple independent confirmations
- Anthropic SDK AbortController listener leak (claude-code#2629) — community-confirmed, Node.js upstream issue linked
- SSE buffering behind Nginx — `X-Accel-Buffering` header pattern (vendor blog + community confirmation)
- Ollama ECONNREFUSED issue tracker — startup probe pattern confirmed

### Tertiary (LOW confidence)
- Latency indicator timing approach — inferred from streaming metrics best practices; no canonical reference

---

*Research completed: 2026-03-29*
*Supersedes: v1.1 SUMMARY.md (retained in git history; prior content covered Dev 1 scope)*
*Ready for roadmap: yes*
