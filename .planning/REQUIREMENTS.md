# Requirements: iTECify v1.2 — AI Peer Integration

*Generated: 2026-03-29*
*Milestone: v1.2*
*Developer: Dev 3 (AI domain)*

---

## Active Requirements

### Shared Contracts (CON)

- [ ] **CON-01**: Developer can extend `AISuggestion` interface in `yjs-schema.ts` with `explanation?: string`, `author?: string`, and `contextHash?: string` fields without breaking existing Dev 1/Dev 2 consumers
- [ ] **CON-02**: Developer can update `AIModel` union in `ai-types.ts` to include `'claude-sonnet-4-6'` and `'claude-sonnet-4-20250514'` alongside existing values
- [ ] **CON-03**: Developer can reference an `AwarenessState` interface from `yjs-schema.ts` that describes `{ name: string; color: string; isAI?: boolean }` for use in both the AI peer and frontend presence components
- [ ] **CON-04**: Developer can use `ai:status` socket event that includes `projectId` parameter (matching the `sandbox:status` pattern) to scope status broadcasts to specific project rooms

### AI Service Layer (AIS)

- [x] **AIS-01**: Developer can call `AnthropicProvider.generate()` and receive a streaming `AsyncGenerator<string>` of response tokens using `@anthropic-ai/sdk` `messages.stream()`, with mid-stream errors re-thrown and 429/529 errors triggering automatic fallback to Ollama
- [x] **AIS-02**: Developer can call `OllamaProvider.generate()` and receive a streaming `AsyncGenerator<string>` using the `ollama` npm client, with a pre-flight availability probe (2s timeout) that sets provider status to `'unavailable'` on ECONNREFUSED without crashing the process
- [x] **AIS-03**: Developer can import three prompt templates from `packages/ai-peer/src/prompts.ts` — `generatePrompt(code, request)`, `fixPrompt(code, errorOutput)`, `explainPrompt(code, selection)` — each enforcing an 8000-character context cap on the code parameter
- [x] **AIS-04**: User can call `GET /api/ai/status` and receive a JSON response listing the availability status of each configured AI provider

### AI CRDT Peer (PEER)

- [ ] **PEER-01**: AI peer connects to Hocuspocus room as a server-side Y.js client using `HocuspocusProviderWebsocket` with `ws` polyfill, sets awareness state `{ name: 'iTECify AI', color: '#8b5cf6', isAI: true }` in the `onConnect` callback, and appears in the Hocuspocus awareness map alongside human users
- [ ] **PEER-02**: User can trigger accept on a suggestion and see the suggestion's code applied to the target `Y.Text` file at the correct character offset (re-read at apply-time) inside a `ydoc.transact()` call that atomically updates the suggestion's status to `'accepted'`; user can trigger reject and see the suggestion's status updated to `'rejected'` in `Y.Map("ai-suggestions")`
- [ ] **PEER-03**: Server creates at most one `AIPeer` per active project room using a promise-keyed `Map<string, Promise<AIPeer>>` that prevents duplicate peer race conditions on concurrent requests; idle peers are destroyed when no human connections remain in the room
- [ ] **PEER-04**: User can emit `ai:suggest` Socket.io event or call `POST /api/ai/suggest` with `{ projectId, prompt, fileKey }` and receive a `{ suggestionId }` response; all users in the project room receive `ai:status` events (`thinking` → `streaming` → `done` | `error`) scoped to the correct `projectId`

### Frontend AI Panel (UI)

- [ ] **UI-01**: User can view a `SuggestionPanel` component that observes `Y.Map("ai-suggestions")` and renders suggestion cards (most-recent first) showing status badge, syntax-highlighted code preview, explanation text, model used, and accept/edit/reject action buttons for pending suggestions; accepted/rejected suggestions collapse into a history section
- [ ] **UI-02**: User can type a message in `ChatSidebar`, submit it as an AI request, see a streaming token-by-token response displayed in real time (with an abort button), and have completed messages stored in a session-ephemeral Zustand store (no `persist` middleware); the active file's content is injected as context with each request
- [ ] **UI-03**: User can open `ModelSelector` and see real-time provider availability (green/red indicator) fetched via 30-second polling of `GET /api/ai/status`; the selected model is stored in the Zustand store and sent with every AI request

### Standalone Test Page (TEST)

- [ ] **TEST-01**: Developer can open `GET /ai-test` in a browser (no React build step, no auth) and use a self-contained HTML test page to: connect to Hocuspocus via y-websocket, submit a prompt to the AI, see `ai:status` events logged, watch suggestions appear in `Y.Map("ai-suggestions")` in real time, and accept or reject suggestions — all without requiring the Monaco editor or Docker sandbox

---

## Future Requirements (Deferred)

- **EditorShell wiring** — Replace AI panel placeholder `div` in `EditorShell.tsx` with `<SuggestionPanel>`, `<ChatSidebar>`, `<ModelSelector>` — deferred to integration phase (Dev 1 controls EditorShell)
- **sandbox:error → auto-fix trigger** — Wire `sandbox:error` Socket.io event from Dev 2 to pre-populate `fixPrompt` in ChatSidebar — deferred to Milestone 2 (requires Dev 2 coordination)
- **Inline diff view** — Monaco diff editor showing red/green hunks like Cursor/Copilot — requires Monaco diff editor without breaking y-monaco binding; v2+
- **Per-hunk accept/reject** — Granular suggestion application at the hunk level — v2+
- **Chat history persistence** — Persist chat messages to Y.Doc or PostgreSQL across sessions — v2+
- **AI "thinking" awareness broadcast** — `isThinking: true` in awareness state during generation — v2+

---

## Out of Scope

- **Inline code editing via chat** — Chat responses are informational or create suggestions; they do not directly modify `Y.Text`
- **Multi-provider support (OpenAI, Gemini)** — Two-provider (Claude + Ollama) is sufficient for v1.2
- **Push-based provider availability** — Polling (`GET /api/ai/status` every 30s) is sufficient for v1.2
- **Zustand `persist` middleware on chat store** — Chat is session-ephemeral by design; `persist` causes Next.js 15 App Router hydration errors (confirmed Zustand #1377)
- **Modifying Dev 1 files** — `apps/web/components/editor/`, `apps/server/src/hocuspocus.ts` — untouchable by Dev 3
- **Modifying Dev 2 files** — `apps/server/src/sandbox-socket.ts`, `apps/web/components/terminal/` — untouchable by Dev 3
- **Hardcoded API keys** — All keys via environment variables only

---

## Traceability

| Requirement | Phase | Notes |
|-------------|-------|-------|
| CON-01 | Phase 15 | AISuggestion extension — additive optional fields, no breaking change |
| CON-02 | Phase 15 | AIModel union extension |
| CON-03 | Phase 15 | AwarenessState interface — new export in yjs-schema.ts |
| CON-04 | Phase 15 | ai:status socket event projectId param — mirrors sandbox:status pattern |
| AIS-01 | Phase 16 | AnthropicProvider — streaming generator, error re-throw, 429/529 fallback trigger |
| AIS-02 | Phase 16 | OllamaProvider — streaming generator, pre-flight probe, ECONNREFUSED handling |
| AIS-03 | Phase 16 | Prompt templates — generate/fix/explain with 8000-char cap |
| AIS-04 | Phase 16 | GET /api/ai/status — provider availability REST endpoint |
| PEER-01 | Phase 17 | AIPeer class — HocuspocusProviderWebsocket + ws polyfill, awareness in onConnect |
| PEER-02 | Phase 17 | Accept/reject flow — ydoc.transact(), re-read offset at apply-time |
| PEER-03 | Phase 17 | PeerManager — promise-keyed map, lazy lifecycle, idle destroy |
| PEER-04 | Phase 17 | Express AI routes + Socket.io ai:suggest handler, room-scoped ai:status |
| UI-01 | Phase 18 | SuggestionPanel — Y.Map observer, accept/reject cards, history section |
| UI-02 | Phase 18 | ChatSidebar — streaming tokens, Zustand store (no persist), abort button |
| UI-03 | Phase 18 | ModelSelector — provider status badges, 30s polling, Zustand selectedModel |
| TEST-01 | Phase 19 | /ai-test standalone HTML test page — no auth, no React, full pipeline validation |

---

*Last updated: 2026-03-29 — Traceability filled by roadmapper for v1.2 milestone (Phases 15-19)*
