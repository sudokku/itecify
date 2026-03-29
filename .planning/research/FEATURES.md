# Feature Landscape: AI Peer Integration (v1.2)

**Domain:** AI coding assistant features for real-time collaborative editor
**Milestone scope:** v1.2 — AI Peer Integration (Dev 3)
**Researched:** 2026-03-29
**Overall confidence:** HIGH for streaming/chat patterns (official SDK docs + multiple verified sources); MEDIUM for Y.js server-side peer pattern (official docs verified, but AI-as-peer is niche application); MEDIUM for provider fallback UX (patterns well-documented, specific implementation is context-dependent)

---

## Milestone Focus

This file covers exclusively the six feature areas being introduced in v1.2. Prior research for the collaborative editor (v1.1) and sandbox (v1.1) remains valid and is not repeated. Dev 3 builds independently on top of two delivered systems:

**Depends on Dev 1 (feat-collab):** Hocuspocus room on port 3001, Y.Doc initialized with `ai-suggestions` Y.Map, Monaco editor, presence/awareness infrastructure.

**Depends on Dev 2 (feat-sandbox):** Express + Socket.io server on port 3002, `ai:suggest` and `ai:status` socket events defined in `socket-events.ts`.

The six feature categories:

1. AI-as-CRDT-peer: server-side Y.js client writing to `ai-suggestions` Y.Map
2. Claude API streaming + Ollama fallback provider layer
3. Suggestion panel UI: accept/edit/reject workflow
4. Chat sidebar with streaming display
5. Model selector with provider availability indicators
6. Standalone HTML test page at `/ai-test`

---

## Feature Landscape

### Category 1: AI-as-CRDT-Peer (AIPeer + PeerManager)

The AI connects to the Hocuspocus room as a first-class Y.js peer, not a REST endpoint writing to a database. It reads current file content from `Y.Map("files")`, runs inference, and writes a structured `AISuggestion` object into `Y.Map("ai-suggestions")`. All connected human clients observe the map update in real time via Y.js CRDT sync.

#### Table Stakes

| Feature | Why Expected | Complexity | Dependency on Existing Work |
|---------|--------------|------------|----------------------------|
| Server-side Y.js WebSocket client connecting to Hocuspocus | The AI must participate in the shared document as a peer. Without this, AI suggestions are delivered out-of-band (REST/Socket.io) and not CRDT-merged — breaking the core product promise | HIGH | Requires Hocuspocus room (Dev 1 phase 6) to be running. Uses `y-websocket` `WebsocketProvider` with Node.js `ws` polyfill. The AI peer authenticates with the same JWT mechanism as human clients — requires `AUTH_SECRET` from the shared env. |
| Writing `AISuggestion` objects to `Y.Map("ai-suggestions")` | This is the delivery mechanism for all suggestions. The Y.Map key is the suggestion ID; the value is the `AISuggestion` struct from `yjs-schema.ts`. Human clients observe the map — no polling required | MEDIUM | Requires the `AISuggestion` schema to be extended: current `yjs-schema.ts` is missing `explanation` and `author` fields noted in PROJECT.md. Contract extension must be agreed before Dev 3 writes to the map. |
| Lazy per-room peer lifecycle (PeerManager) | A single global AI process is insufficient. Each project room needs its own connected peer that can be spun up on first `ai:suggest` request and torn down on inactivity | MEDIUM | No existing infrastructure — Dev 3 builds this. PeerManager maps `projectId → AIPeer`. Peers connect to `ws://localhost:3001/[projectId]` (Hocuspocus room URL pattern). |
| AI awareness state (`isAI: true`, name, color) | The presence bar (Dev 1) reads `awareness.getStates()`. The AI peer should appear as a named collaborator with a distinct visual indicator, not as a ghost entry | LOW | Requires Dev 1 awareness implementation to be running. AI peer sets `awareness.setLocalStateField("user", { name: "AI Peer", color: "#a855f7", isAI: true })` after connecting. The `isAI` flag is not in the current `AISuggestion` type — needs schema addition noted in PROJECT.md. |

#### Complexity Pitfalls

- **Y.js server-side connection requires `ws` polyfill.** `WebsocketProvider` in y-websocket uses the browser `WebSocket` global. In Node.js, pass `WebSocketPolyfill: require('ws')` as a constructor option. Missing this silently fails to connect.
- **Connecting to a Hocuspocus room requires the auth token.** The AI peer must obtain a valid JWT (signed with `AUTH_SECRET`) before connecting. This is the same secret Auth.js uses — Dev 3 needs the secret in the server environment and must sign a service-account JWT (not a user JWT).
- **Y.js map writes must happen after the provider syncs.** The `synced` event on `WebsocketProvider` signals that the initial document state has been received. Writing to the map before sync means the AI peer may overwrite state from the server. Always await `provider.once("synced", ...)` before writing.
- **PeerManager must handle Hocuspocus reconnects.** Hocuspocus can restart or disconnect. The `WebsocketProvider` has auto-reconnect built in, but the peer should re-set its awareness state on reconnect (observe the `status` event).

---

### Category 2: AI Provider Layer (Claude + Ollama Streaming)

The provider layer abstracts inference calls behind a shared `AsyncGenerator<string>` interface. Claude is the primary provider; Ollama is the local fallback. The system auto-detects availability at request time and falls back silently.

#### Table Stakes

| Feature | Why Expected | Complexity | Dependency on Existing Work |
|---------|--------------|------------|----------------------------|
| Claude API streaming via `@anthropic-ai/sdk` | Streaming is the baseline expectation for any LLM interface. A response that waits until completion before rendering feels broken. The Anthropic SDK `messages.stream()` method returns an async iterable of delta events | MEDIUM | None — pure `packages/ai-peer` implementation. The `AIModel` enum in `ai-types.ts` needs `claude-sonnet-4-20250514` added (PROJECT.md contract extension). |
| Ollama local fallback streaming | Provides inference when Claude API is unavailable (no key, rate limit, network). `ollama` npm package or direct fetch to `http://localhost:11434/api/generate` with `stream: true`. Health check via `GET /api/tags` before attempting | LOW | None — local-only. Availability check is a simple fetch with `AbortController` timeout (2s). If Ollama is unreachable, skip to error state rather than hanging. |
| AsyncGenerator interface shared by both providers | Both providers must expose the same `AsyncGenerator<string>` signature so the AIPeer class calls one interface regardless of which backend is active. Simplifies provider switching and testing | MEDIUM | None — internal to `packages/ai-peer`. |
| Prompt templates (generate, fix, explain) | The three prompt types map to distinct use cases. "Generate" = write code from context; "fix" = repair error output from sandbox; "explain" = describe selected code. Each needs a different system prompt and context injection | MEDIUM | "Fix" prompt benefits from sandbox error output (Dev 2's `sandbox:error` Socket.io event). The `AIServiceRequest` in `ai-types.ts` carries `context: string` — the prompt template constructs the system/user messages from this. |
| Automatic fallback (Claude → Ollama → error) | Users should not see an error when Claude is unavailable if Ollama is running locally. Fallback must be transparent in the UI — the model indicator updates to show which provider is actually serving | MEDIUM | Feeds into ModelSelector (Category 5). The Socket.io `ai:status` event already exists in `socket-events.ts` — extend with fallback state notification. |

#### Differentiators

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Fix prompt pre-populated from sandbox error output | When a run fails (Dev 2 emits `sandbox:error`), the AI peer can be triggered automatically with the stderr as context. The "fix" prompt is pre-loaded rather than requiring the user to manually copy error text | MEDIUM | Requires Socket.io coordination: Dev 2's `sandbox:error` event on port 3002 triggers `ai:suggest` with the error context. This wiring happens in the Express server, not in the frontend. |
| Context-aware generation (active file + cursor position) | The suggestion is scoped to `lineStart`/`lineEnd` from `AIServiceRequest` — the AI receives only the relevant code window, not the entire file. Reduces context window consumption and improves suggestion precision | MEDIUM | The `AIServiceRequest` contract already supports this (`file`, `lineStart`, `lineEnd`, `context`). Implemented in the prompt template construction. |

#### Complexity Pitfalls

- **Partial token buffering.** LLM APIs emit incomplete markdown, partial code fences, and cut-off words. The streaming consumer must buffer tokens before writing a final suggestion to the Y.Map. Do not write partial code to `ai-suggestions` on each token — write once when the stream completes.
- **Context window overflow.** Sending the entire file as context is the easiest implementation but will overflow for large files and degrade suggestion quality. The `lineStart`/`lineEnd` window in `AIServiceRequest` enforces bounded context. Add a hard character limit (e.g., 8000 chars) as a safeguard regardless.
- **AbortController required for Ollama.** Unlike the Anthropic SDK (which handles timeouts), raw Ollama fetch calls block indefinitely if the server is unresponsive. Wrap every Ollama request in `AbortController` with a 30s timeout matching the sandbox exec timeout.
- **Rate limit 429s from Claude API should trigger Ollama fallback, not surface as user-visible errors.** The fallback logic must catch 429 and 5xx responses, not just network errors.

---

### Category 3: Suggestion Panel UI (Accept / Edit / Reject)

The SuggestionPanel is a React component that observes `Y.Map("ai-suggestions")` and renders one card per pending suggestion. Each card shows the suggested code with syntax highlighting, which file and line range it targets, which model generated it, and three action buttons: accept, edit (opens inline editor), reject.

#### Table Stakes

| Feature | Why Expected | Complexity | Dependency on Existing Work |
|---------|--------------|------------|----------------------------|
| Y.Map observer rendering suggestion cards | The panel must react to new suggestions written by the AI peer without polling. `ydoc.getMap("ai-suggestions").observe(event => ...)` fires whenever any peer adds, updates, or deletes a key | MEDIUM | Requires Dev 1's Y.Doc to be initialized with the `ai-suggestions` key. The placeholder AI panel slot in the editor layout (Dev 1 phase 7) is the mounting point. |
| Accept action: applies code to Y.Text file | "Accept" means the suggested code replaces the targeted line range in `Y.Map("files").get(suggestion.file)` — the same Y.Text that Monaco is editing. The acceptance is a Y.js transaction, so all peers see the code applied instantly | HIGH | Requires Dev 1's Monaco + Y.js file binding to be in place. This is the highest-complexity interaction because it bridges two Y.js structures: the suggestion map and the file text. The operation is: get Y.Text for the file, apply `yText.delete(offset, length); yText.insert(offset, newCode)` within `ydoc.transact()`. |
| Reject action: removes suggestion from Y.Map | "Reject" deletes the suggestion entry from `Y.Map("ai-suggestions")`. Simple — one `map.delete(id)` call. All peers' panels update immediately | LOW | No external dependency beyond Y.Map write access. |
| Status update on accept/reject | The `AISuggestion.status` field tracks `'pending' | 'accepted' | 'rejected'`. On accept/reject, update the status field before deleting (for audit trail if needed in later milestones) | LOW | Requires the current `AISuggestion` schema. No new dependencies. |
| Syntax-highlighted code preview | The suggestion card must show a readable code preview, not a raw string. Use Monaco's `editor.colorize()` static API or a lightweight library (e.g., `highlight.js` or Shiki) — no full Monaco editor instance needed | MEDIUM | Monaco is already loaded on the page (Dev 1). Use the `monaco.editor.colorize()` API to produce highlighted HTML without mounting a new editor instance. |

#### Differentiators

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Edit action: inline code editor before accepting | Instead of accepting verbatim, the user can modify the suggestion in a small inline editor before applying it. This is the "edit" state — the card switches from a static preview to an editable Monaco instance | HIGH | Spawns a minimal Monaco editor instance inside the card with the suggestion code pre-loaded. On "Apply" it commits the edited version to the Y.Text file. Complexity: lifecycle management of the inline editor (mount/unmount), keyboard shortcuts (Cmd+Enter to apply, Esc to cancel). |
| Suggestion attribution (model + author) | Each card shows which model generated it and at what time. This helps users calibrate trust — "Claude suggested this" vs "Ollama suggested this" | LOW | Requires `author` and model fields in `AISuggestion` (contract extension noted in PROJECT.md). Pure display — no logic complexity. |
| Broadcast awareness when AI is "thinking" | The AI peer sets `awareness.setLocalStateField("isThinking", true)` while inference runs. Human clients can show a "AI is thinking..." indicator in the presence bar | LOW | Awareness is already established (Dev 1). Purely additive state field. |

#### Anti-Features (Do Not Build in v1.2 M1)

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Inline diff view (red/green hunks like Cursor/Copilot) | Inline diff is the SOTA pattern for accept/reject (Cursor, GitHub Copilot Edits, VS Code) | Requires Monaco diff editor instance and mapping suggestion line ranges to editor decorations. The Monaco diff editor is a separate component from the standard editor — adding it without breaking the existing Y.js Monaco binding is a non-trivial integration. Estimated 2–3x complexity increase over a card-based panel | Use a card-based panel with a static code preview for M1. Inline diff is a strong v2 target once the acceptance mechanism is proven stable. |
| Per-hunk accept/reject (partial suggestion acceptance) | Users want to cherry-pick lines from a suggestion | Requires parsing the suggestion into diff hunks, tracking which hunks are selected, and applying only selected ranges to the Y.Text. Multiply the complexity of the full acceptance operation by N hunks | Full accept or full reject only in M1. Partial acceptance is v2+. |
| Suggestion history / undo trail | Users want to undo an accepted suggestion | Y.js has built-in `UndoManager` per Y.Text, so accepted changes are already undoable via Ctrl+Z in Monaco. A separate history UI adds no unique value in M1 | Rely on Y.js UndoManager. Surface "accepted change is undoable" in onboarding. |
| Multiple simultaneous AI suggestions across files | A batch suggestion mode covering several files at once | Writing to multiple Y.Texts in one transaction requires careful ordering and the Y.Map display becomes a multi-item queue. Interaction model becomes complex (which suggestion do you act on first?) | One suggestion at a time per trigger. Queue is implicit — new suggestions appear as cards. Batch mode is v2+. |

---

### Category 4: Chat Sidebar with Streaming Display

The ChatSidebar is a persistent panel where users send freeform messages to the AI. Responses stream token-by-token. The chat history is local to the session (not persisted to Y.Doc or PostgreSQL in M1 — see anti-features below). State is managed by Zustand.

#### Table Stakes

| Feature | Why Expected | Complexity | Dependency on Existing Work |
|---------|--------------|------------|----------------------------|
| Message send → streaming response display | Streaming is the baseline expectation. Waiting for a full response before rendering feels broken. Users have been trained by ChatGPT/Claude.ai to expect token-by-token display | MEDIUM | Requires port 3002 Socket.io connection (Dev 2). The `ai:status` event sequence (`thinking → streaming → done`) is defined in `socket-events.ts`. Dev 3 adds streaming token events to the socket contract. |
| Abort/cancel streaming response | Users need to stop a generation mid-stream. Missing this is a visible gap — users feel trapped when the AI generates a long irrelevant response | LOW | `AbortController` on the server side cancels the Anthropic stream. Socket.io emits a cancel event from client → server. The Anthropic SDK `stream.controller.abort()` terminates the async generator. |
| Zustand store for chat history (messages array) | Chat state must survive panel close/reopen without resetting. Zustand provides a simple client-side store without boilerplate. The store shape: `{ messages: Message[], isStreaming: boolean, streamingContent: string }` | LOW | No external dependency — pure frontend state. Zustand is already in the dependency list as the intended state manager. |
| Code block rendering in chat responses | AI responses contain fenced code blocks. Rendering them as plain text is unacceptable. Use a Markdown renderer with syntax highlighting (e.g., `react-markdown` + `rehype-highlight` or the Monaco colorize API) | MEDIUM | Monaco is already loaded. `react-markdown` + a highlight plugin is the standard pattern. Partial code block buffering is required — do not render a closing fence before it arrives (incomplete ``` causes layout thrash). |
| Auto-scroll to latest message | The chat view must scroll to the bottom as tokens stream in. Naive implementation re-scrolls on every render, causing jank. Use `useRef` on the scroll container and only scroll when near the bottom or when a new user message is sent | LOW | Pure React pattern. No external dependency. |

#### Differentiators

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Active file context injected into chat system prompt | The AI receives the currently open file's content as background context for chat messages. "Explain this" or "What's wrong here?" queries become more accurate without requiring the user to paste code | MEDIUM | Reads `Y.Map("files").get(activeFile)` from the shared Y.Doc and injects it as a system prompt prefix. Requires the active file path to be accessible from the chat sidebar — either passed as a prop or read from a shared Zustand store. |
| "Ask about selection" action in Monaco context menu | Right-clicking selected code adds an option to send it directly to chat. Reduces friction for the most common ask-about-code workflow | MEDIUM | Monaco context menu extension: `editor.addAction({ id: "ask-ai", label: "Ask AI about selection", contextMenuGroupId: "ai", ... })`. Reads `editor.getSelection()` and emits to chat store. Requires the editor instance to be accessible from a context that also has the chat store. |

#### Anti-Features (Do Not Build in v1.2 M1)

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Persistent chat history (Y.Doc or PostgreSQL) | Users want chat to survive page refresh | Persisting chat to Y.Doc adds unbounded growth to the shared document — every message from every user accumulates forever. Persisting to PostgreSQL requires a new schema migration, API route, and loading state. Neither is justified for M1 when the collaboration value comes from suggestions, not chat history | Session-scoped Zustand store. History resets on page reload. Persistence is v2+. |
| Inline code application from chat responses | Users want to click "Apply" on code blocks in chat responses and have them applied to the editor | Bridges the chat sidebar with the Y.Text file layer — same complexity as the suggestion accept interaction, but without the structured suggestion format (no `lineStart`/`lineEnd`) to target the right location | Use the suggestion panel for structured code changes. Chat is for explanation and freeform queries only in M1. |
| Multi-turn conversation memory beyond the current session | Users want the AI to remember previous sessions | Requires session storage, a summarization step, and context injection on reconnect. Not a Day 1 feature for any AI coding tool | In-session multi-turn context is supported (messages array is injected into the prompt). Cross-session memory is v2+. |
| Voice input | Some AI tools support speech-to-text | No existing infrastructure; adds a media permissions flow; niche use case for a developer coding tool | Text-only input in M1. |

---

### Category 5: Model Selector with Provider Availability Indicators

The ModelSelector is a dropdown/combobox component that lets users choose between available AI models. It displays a status badge per provider (available / unavailable / fallback-active). Availability is checked by polling a server health endpoint.

#### Table Stakes

| Feature | Why Expected | Complexity | Dependency on Existing Work |
|---------|--------------|------------|----------------------------|
| Dropdown/combobox listing available models | Users need to see which models exist and select one. Standard in every multi-provider AI tool. Models: `claude-3-5-sonnet`, `claude-3-haiku`, `ollama-local` (from `ai-types.ts`), plus the new `claude-sonnet-4-20250514` | LOW | shadcn/ui `Select` or `Command` (combobox) component. Already initialized in the project. No backend dependency — model list is static from the `AIModel` type. |
| Provider status badge (available / unavailable / fallback) | Users need to understand why a model might not be responding. The `AIProviderStatus` type in `ai-types.ts` already defines the three states. A coloured dot or badge next to each model conveys status at a glance | LOW | Pure display component using the existing `AIProviderStatus` type. Badge colors: green = available, yellow = fallback, red = unavailable. |
| Server-side availability check endpoint (`GET /api/ai/status`) | The frontend polls a server endpoint that checks Claude API reachability and Ollama `GET /api/tags` in parallel. Returns `{ claude: AIProviderStatus, ollama: AIProviderStatus }` | MEDIUM | Requires a new Express route on port 3002 (Dev 2 delivered the Express server). Dev 3 adds the `/api/ai/status` route. Claude availability: attempt a minimal API call with a 3s timeout. Ollama availability: `GET http://localhost:11434/api/tags` with a 2s timeout. |
| Polling interval for availability refresh | Status can change (API key expires, Ollama process restarts). A 30s polling interval via `setInterval` or `useEffect` with a cleanup keeps the indicators fresh without hammering the server | LOW | Standard `useEffect` + `fetch` pattern. Poll every 30s. Clear interval on component unmount. No library needed. |
| Persist selected model to Zustand store | The selected model must be accessible to the chat sidebar and suggestion trigger without prop drilling | LOW | Same Zustand store as chat state. Add `selectedModel: AIModel` and `setModel(model: AIModel)` to the store. |

#### Differentiators

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Automatic model downgrade notification | When Claude becomes unavailable mid-session and the system falls back to Ollama, show a transient toast: "Switched to Ollama — Claude API unavailable". Users understand why response quality might differ | LOW | Toast from shadcn/ui `sonner` (already in the project as a shadcn component). Triggered by comparing previous and current provider status after a poll. |
| Latency indicator (response time badge) | Show approximate response time per model based on previous requests. Helps users choose between speed (Ollama local, no network) and quality (Claude API) | MEDIUM | Track time-to-first-token per provider in the Zustand store. Display as "~Xms" badge next to provider name. Requires timing instrumentation in the streaming consumer. |

#### Anti-Features (Do Not Build in v1.2 M1)

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Real-time provider availability via WebSocket push | Avoids polling delay when a provider goes down | Requires a server-side health monitoring loop that pushes events over the existing Socket.io connection. Adds state management complexity and a new event type to the socket contract | 30s polling is imperceptible latency for a status indicator. Push-based availability is v2+. |
| API key configuration UI in the app | Users want to enter their Anthropic API key in the browser | Storing API keys in frontend state or localStorage is a security anti-pattern. Keys must live in the server `.env` | Document env configuration in CLAUDE.md. No in-app key management in M1. |
| Support for additional providers (OpenAI, Gemini, Cohere) | Users want model diversity | Each provider needs a streaming adapter and availability check. The `AIModel` type in `ai-types.ts` is the authoritative list — adding providers requires a contract extension and team sign-off | Claude + Ollama covers the production + local development use cases. Multi-provider is v2+ with a proper provider plugin system. |

---

### Category 6: Standalone Test Page (`/ai-test`)

A single HTML file served by Express at `/ai-test` that allows Dev 3 to test all AI features without requiring Next.js, React build pipeline, Monaco editor, or Hocuspocus. Mirrors the `/sandbox-test` pattern delivered by Dev 2 (phase 14).

#### Table Stakes

| Feature | Why Expected | Complexity | Dependency on Existing Work |
|---------|--------------|------------|----------------------------|
| No-auth, no-Monaco, no-React HTML page | Isolates the AI pipeline from all other systems. Critical for debugging: if suggestions don't appear, is it the Y.js peer? The provider? The UI observer? The test page removes the UI layer from the equation | LOW | Pattern directly mirrors Dev 2's `/sandbox-test` page. The Express server on port 3002 serves a static HTML file from a route handler. No build step. |
| Trigger `ai:suggest` via button + display Y.Map state | A form with project ID and context inputs. "Suggest" button emits the Socket.io event. Below it, a live display of the current `ai-suggestions` Y.Map content (raw JSON dump) updates as the AI peer writes | MEDIUM | Requires Socket.io client CDN import in the HTML file. Also requires a lightweight Y.js WebSocket client (y-websocket UMD build) to observe the Y.Map directly in the browser without React. |
| Display `ai:status` event stream | Show the status sequence (`thinking → streaming → done`) as a live log, verifying the Socket.io event pipeline | LOW | Simple Socket.io `on("ai:status", ...)` listener appending to a `<pre>` element. |
| Provider status display | Show which provider is active (Claude or Ollama) by calling the `/api/ai/status` endpoint | LOW | Plain `fetch("/api/ai/status")` call on page load and after each suggestion trigger. |

---

## Feature Dependencies

```
[AIPeer — Y.js WebSocket client]
    └──requires──> [Hocuspocus room (Dev 1 phase 6)]
    └──requires──> [ai-suggestions Y.Map initialized in Y.Doc (Dev 1 phase 6)]
    └──requires──> [AUTH_SECRET in server environment for JWT signing]
    └──requires──> [AISuggestion schema extended with explanation + author (contract)]
    └──produces──> [AISuggestion entries visible to all human clients in real time]

[PeerManager — per-room AIPeer lifecycle]
    └──requires──> [AIPeer class]
    └──requires──> [Socket.io ai:suggest event (Dev 2 phase 12 socket contract)]
    └──triggered by──> [Socket.io ai:suggest emission from frontend]

[Claude Provider]
    └──requires──> [ANTHROPIC_API_KEY in server environment]
    └──requires──> [AIModel extended with claude-sonnet-4-20250514 (contract)]
    └──exposes──> [AsyncGenerator<string> streaming interface]

[Ollama Provider]
    └──requires──> [Ollama process running at localhost:11434]
    └──health-checked via──> [GET http://localhost:11434/api/tags (2s timeout)]
    └──exposes──> [AsyncGenerator<string> streaming interface]

[Provider Fallback Logic]
    └──requires──> [Claude Provider + Ollama Provider]
    └──notifies──> [Socket.io ai:status event (fallback state)]
    └──feeds──> [ModelSelector status badge]

[SuggestionPanel]
    └──requires──> [ai-suggestions Y.Map via HocuspocusProvider (Dev 1)]
    └──requires──> [Placeholder AI panel slot in editor layout (Dev 1 phase 7)]
    └──accept action requires──> [Y.Text for target file via Y.Map("files") (Dev 1)]
    └──accept action must use──> [ydoc.transact() for atomic write]

[ChatSidebar]
    └──requires──> [Socket.io connection to port 3002 (Dev 2)]
    └──requires──> [ai:status Socket.io event (defined in socket-events.ts)]
    └──state managed by──> [Zustand store (shared with ModelSelector)]
    └──active file context from──> [Y.Map("files") active file (Dev 1)]

[ModelSelector]
    └──requires──> [GET /api/ai/status route (Dev 3 adds to Express server)]
    └──state managed by──> [Zustand store (shared with ChatSidebar)]
    └──feeds──> [provider selection into PeerManager request]

[/ai-test standalone page]
    └──requires──> [Express server on port 3002 (Dev 2)]
    └──requires──> [Socket.io events wired (PeerManager + providers)]
    └──requires──> [y-websocket UMD build accessible via CDN or static serve]
    └──no dependency on──> [Next.js, React, Monaco, Hocuspocus direct client]
```

### Critical Dependency Notes

- **Schema contract extension is a blocking dependency.** `AISuggestion` in `yjs-schema.ts` needs `explanation` and `author` fields. `AIModel` in `ai-types.ts` needs `claude-sonnet-4-20250514`. The AI peer cannot write valid objects to the Y.Map until this is done and agreed on. This must be resolved before any other Dev 3 phase begins.
- **The suggestion accept action is the highest-risk integration point.** It writes to both `Y.Map("ai-suggestions")` (delete key) and `Y.Map("files")` (modify Y.Text) in the same transaction. If the Y.Text position calculation is wrong (e.g., line start offset off by one), the code is inserted at the wrong position for all peers. This requires careful line-offset-to-character-offset conversion using the Y.Text content.
- **PeerManager connects to Hocuspocus at `ws://localhost:3001/[projectId]`.** The Hocuspocus room URL must match exactly — Dev 1 sets the room name equal to the `projectId`. If the format changes, the AI peer connects to a different room.
- **Port 3001 is exclusively Hocuspocus.** The AI peer's Y.js WebSocket connection goes to port 3001. All Socket.io AI events go to port 3002. Dev 3 must not conflate these. The AI peer process lives in `packages/ai-peer` and connects to both ports for different purposes.
- **The Zustand store must be initialized before the editor mounts.** If `ModelSelector` and `ChatSidebar` share a Zustand store, the store must be created at the app level, not inside either component, to avoid initialization race conditions.

---

## MVP Definition for v1.2

### Build in This Milestone (M1 Core)

Minimum set needed to validate the AI-as-peer concept end-to-end.

- [ ] `packages/ai-peer`: `AIPeer` class connecting to Hocuspocus room via y-websocket with `ws` polyfill, authenticated with service-account JWT
- [ ] `packages/ai-peer`: `PeerManager` mapping `projectId → AIPeer`, lazy init on first `ai:suggest` event
- [ ] `packages/ai-peer`: Claude streaming provider (`AsyncGenerator<string>`) using `@anthropic-ai/sdk`
- [ ] `packages/ai-peer`: Ollama streaming provider (`AsyncGenerator<string>`) using raw fetch to `localhost:11434`
- [ ] `packages/ai-peer`: Fallback logic (Claude → Ollama → error) with availability pre-check
- [ ] `packages/ai-peer`: Three prompt templates (generate, fix, explain) with bounded context window (8000 char max)
- [ ] Express route `POST /api/ai/suggest` (triggers PeerManager) and `GET /api/ai/status` (provider health)
- [ ] Socket.io events wired: `ai:suggest` triggers PeerManager; `ai:status` broadcasts status
- [ ] `SuggestionPanel` React component observing `ai-suggestions` Y.Map, rendering cards with accept/reject
- [ ] Accept action: Y.js transaction writing suggestion code to Y.Text at target line range
- [ ] Reject action: delete key from `ai-suggestions` Y.Map
- [ ] Syntax-highlighted code preview in suggestion cards (Monaco `colorize` API or `highlight.js`)
- [ ] `ChatSidebar` React component with Zustand store, streaming token display, abort button
- [ ] `ModelSelector` React component with status badges, 30s availability polling
- [ ] `/ai-test` standalone HTML page: trigger `ai:suggest`, observe Y.Map output, display `ai:status` log
- [ ] Schema contract extensions: `AISuggestion.explanation`, `AISuggestion.author`, `AIModel` with `claude-sonnet-4-20250514`

### Defer to M2 / v2+

- [ ] Inline diff view (red/green hunks) — high complexity, v2+
- [ ] Per-hunk accept/reject — requires diff parsing, v2+
- [ ] Chat history persistence (Y.Doc or PostgreSQL) — v2+
- [ ] Inline code application from chat — v2+
- [ ] AI context menu in Monaco ("Ask AI about selection") — nice to have, add if time allows in M1
- [ ] Fix prompt auto-trigger from sandbox error — wiring complexity, M2 after integration proven
- [ ] Multi-provider support (OpenAI, Gemini) — v2+ with plugin architecture
- [ ] Push-based provider availability (vs polling) — v2+
- [ ] Voice input — v2+

---

## Complexity Summary (for Phase Scoping)

| Feature Category | Complexity | Key Risk |
|-----------------|------------|---------|
| AI-as-CRDT-peer (AIPeer + PeerManager) | HIGH | Y.js sync timing; JWT for service account; reconnect handling |
| Provider layer (Claude + Ollama + fallback) | MEDIUM | Token buffering; AbortController; context window limits |
| Suggestion accept action (Y.Text write) | HIGH | Line-offset-to-char-offset mapping; atomic Y.js transaction across two structures |
| Suggestion panel UI (observe + render cards) | MEDIUM | Y.Map observer pattern; Monaco colorize API |
| Chat sidebar (streaming display + Zustand) | MEDIUM | Partial markdown buffering; abort on unmount; functional setState in async callbacks |
| Model selector (health polling + badges) | LOW | Standard polling pattern; shadcn/ui components already available |
| Standalone test page | LOW | UMD builds; no React — same pattern as Dev 2's sandbox-test |

---

## Sources

- [Anthropic TypeScript SDK — npm](https://www.npmjs.com/package/@anthropic-ai/sdk) — official registry listing, verified 2026-03-29
- [Anthropic Streaming Messages API](https://docs.anthropic.com/claude/reference/messages-streaming) — official Anthropic docs
- [Ollama JavaScript library — GitHub](https://github.com/ollama/ollama-js) — official Ollama org
- [Ollama API reference](https://github.com/ollama/ollama/blob/main/docs/api.md) — official Ollama docs (health endpoint: `GET /api/tags`)
- [y-websocket — Yjs Docs](https://docs.yjs.dev/ecosystem/connection-provider/y-websocket) — official Yjs docs (WebSocketPolyfill option)
- [y-websocket — GitHub](https://github.com/yjs/y-websocket) — official Yjs repo
- [Inline diff acceptance UX — Claude Code issue #31395](https://github.com/anthropics/claude-code/issues/31395) — community feature request surfacing current UX gap
- [GitHub Copilot inline suggestions — VS Code docs](https://code.visualstudio.com/docs/copilot/ai-powered-suggestions) — official Microsoft docs
- [Streaming LLM UI patterns — DEV Community](https://dev.to/pockit_tools/the-complete-guide-to-streaming-llm-responses-in-web-applications-from-sse-to-real-time-ui-3534) — MEDIUM confidence: community article, patterns verified against SDK behavior
- [AI Chat UI best practices — DEV Community](https://dev.to/greedy_reader/ai-chat-ui-best-practices-designing-better-llm-interfaces-18jj) — MEDIUM confidence: community article
- [LLM provider fallback patterns — Statsig](https://www.statsig.com/perspectives/providerfallbacksllmavailability) — MEDIUM confidence: vendor blog, patterns independently confirmed
- [Claude API circuit breaker — SitePoint](https://www.sitepoint.com/claude-api-circuit-breaker-pattern/) — MEDIUM confidence: community article
- [shadcn/ui AI model selector component](https://www.shadcn.io/ai/model-selector) — official shadcn/ui component registry

---

*Feature research for: iTECify v1.2 — AI Peer Integration (AIPeer + CRDT peer + suggestion/chat UI)*
*Researched: 2026-03-29*
*Supersedes: v1.1 FEATURES.md (retained in git history; prior content was Dev 1 scope)*
