# Architecture Patterns

**Domain:** AI Peer Integration into existing two-server monorepo (iTECify v1.2)
**Researched:** 2026-03-29
**Confidence:** HIGH — based on direct codebase inspection and verified library documentation

---

## Context: What Already Exists (Non-Negotiable)

Constraints inherited from Dev 1 and Dev 2. These files define the boundaries Dev 3 must respect.

| File | Owner | Status | Touch? |
|------|-------|--------|--------|
| `apps/server/src/hocuspocus.ts` | Dev 1 | COMPLETE | NO |
| `apps/server/src/express.ts` | Dev 2 | COMPLETE | YES — additive: two lines only |
| `apps/server/src/sandbox-socket.ts` | Dev 2 | COMPLETE | NO |
| `apps/web/src/components/editor/EditorShell.tsx` | Dev 1 | COMPLETE | YES — replace placeholder div only |
| `apps/web/src/lib/editor/useYjsProvider.ts` | Dev 1 | COMPLETE | NO |
| `packages/shared/src/ai-types.ts` | Shared | Active contract | YES — additive extension only |
| `packages/shared/src/yjs-schema.ts` | Shared | Active contract | YES — additive extension only |
| `packages/shared/src/socket-events.ts` | Shared | Active contract | NO — `ai:suggest` and `ai:status` already defined |
| `packages/ai-peer/src/index.ts` | Dev 3 | Stub (empty export) | YES — implement |

---

## New vs Modified Files

### New Files (Dev 3 creates from scratch)

```
apps/server/src/ai/
  service.ts              — AIService class (streaming generation, provider fallback)
  providers/
    claude.ts             — AnthropicProvider: wraps @anthropic-ai/sdk messages.stream()
    ollama.ts             — OllamaProvider: wraps ollama npm package stream
  peer-manager.ts         — PeerManager: lazy AIPeer lifecycle, one per project room
  routes.ts               — Express Router mounted at /api/ai on port 3002

packages/ai-peer/src/
  peer.ts                 — AIPeer class: server-side HocuspocusProvider Y.js peer

apps/web/src/components/ai-panel/
  SuggestionPanel.tsx     — Y.Map observer, accept/edit/reject suggestion cards
  ChatSidebar.tsx         — streaming chat UI with Zustand store
  ModelSelector.tsx       — provider availability display

apps/web/src/lib/ai/
  useAISuggestions.ts     — hook: observes Y.Map('ai-suggestions'), returns typed array
  useAISocket.ts          — hook: manages ai:suggest emission, ai:status listener

apps/server/test/
  ai-test.html            — standalone test page served by Express at GET /ai-test
```

### Modified Files (additive changes only, no deletions)

```
apps/server/src/express.ts               — add one import + one app.use() line
apps/web/src/components/editor/EditorShell.tsx
                                         — replace "AI Peer (coming soon)" div with panel components
packages/shared/src/ai-types.ts          — add 'claude-sonnet-4-20250514' to AIModel union
packages/shared/src/yjs-schema.ts        — add optional explanation? and author? to AISuggestion
packages/ai-peer/src/index.ts            — replace empty export with AIPeer re-export
apps/server/package.json                 — add @anthropic-ai/sdk, ollama, ws, @types/ws
packages/ai-peer/package.json            — add yjs, @hocuspocus/provider, ws, @types/ws
```

---

## System Architecture Diagram

```
Browser (port 3000 — Next.js)
  EditorShell.tsx
    |
    +-- useYjsProvider()  ----ws:3001----> Hocuspocus (Dev 1, UNTOUCHED)
    |     Y.Doc (shared)                  onAuthenticate: JWT verify
    |                                     SQLite persistence
    +-- useAISuggestions(ydoc)            |
    |     Y.Map('ai-suggestions').observe |
    |     returns AISuggestion[]          |
    |                                     |
    +-- SuggestionPanel                   |
    |     renders suggestion cards        |
    |     accept -> ydoc.transact()       |
    |                                     |
    +-- ChatSidebar                       |
    |     ai:suggest emit -> Socket.io    |
    |     ai:status listener              |
    |                                     |
    +-- ModelSelector                     |
          GET /api/ai/status (REST)       |
                                          |
Socket.io (port 3002 — Express, Dev 2)    |
  io.on('connection')                     |
    sandbox:run / terminal:input  (UNTOUCHED)
    ai:suggest -------> PeerManager       |
                          |               |
                          v               |
                        AIService         |
                        generate()        |
                        AsyncGenerator    |
                          |               |
                          v               |
                        AIPeer            |
                        writeSuggestion() |
                          |               |
                    HocuspocusProvider ----ws:3001--> Hocuspocus
                    (ws polyfill)         |            broadcasts CRDT update
                                          |            to ALL peers including browser
                                          |
                                          +-- SQLite (Y.Doc state)
```

---

## Component Boundaries

| Component | Responsibility | Package | Communicates With |
|-----------|---------------|---------|-------------------|
| `AIService` | Streaming text generation; provider selection and fallback (Claude then Ollama then error) | `apps/server` | AnthropicProvider, OllamaProvider |
| `AnthropicProvider` | Wraps `@anthropic-ai/sdk` `messages.stream()`, yields string chunks via AsyncGenerator | `apps/server` | Anthropic API (HTTPS) |
| `OllamaProvider` | Wraps `ollama` npm package stream, same AsyncGenerator interface as AnthropicProvider | `apps/server` | Ollama HTTP API (local) |
| `AIPeer` | Server-side Y.js peer; connects to Hocuspocus via `HocuspocusProviderWebsocket` + `ws` polyfill; writes to `ai-suggestions` Y.Map | `packages/ai-peer` | Hocuspocus port 3001 |
| `PeerManager` | Lazy per-room AIPeer lifecycle map; `getOrCreate(projectId)`, `destroy(projectId)` | `apps/server` | AIPeer, AIService |
| `routes.ts` | Express Router for `/api/ai/*` REST endpoints, `/ai-test` page, `ai:suggest` socket handler | `apps/server` | PeerManager, AIService |
| `SuggestionPanel` | Observes `Y.Map('ai-suggestions')` independently; renders accept/edit/reject cards | `apps/web` | Y.Doc (via prop from EditorShell) |
| `ChatSidebar` | Emits `ai:suggest` via Socket.io; observes `ai:status`; Zustand for local chat state | `apps/web` | Socket.io port 3002 |
| `ModelSelector` | Fetches `/api/ai/status` (REST GET); displays provider availability badges | `apps/web` | Express port 3002 |
| `useAISuggestions` | Custom hook wrapping `Y.Map('ai-suggestions').observe()`; returns typed `AISuggestion[]` | `apps/web` | Y.Doc passed as prop |

---

## Integration Point 1: AIPeer Connects to Hocuspocus

**Constraint:** AIPeer must connect to port 3001 from within the Node.js server process. No browser WebSocket is available. Hocuspocus's `onAuthenticate` hook requires a valid JWT signed with `AUTH_SECRET`.

**The `HocuspocusProviderWebsocket` pattern (v2+):** The `@hocuspocus/provider` API changed in v2. The old `WebsocketPolyfill` option on `HocuspocusProvider` no longer exists. The correct pattern uses a separate `HocuspocusProviderWebsocket` instance passed via `websocketProvider`:

```typescript
// packages/ai-peer/src/peer.ts
import * as Y from 'yjs'
import { HocuspocusProvider, HocuspocusProviderWebsocket } from '@hocuspocus/provider'
import WebSocket from 'ws'
import { YDOC_KEYS, AI_PEER } from '@itecify/shared'
import type { AISuggestion } from '@itecify/shared'

export class AIPeer {
  private ydoc: Y.Doc
  private provider: HocuspocusProvider
  private socket: HocuspocusProviderWebsocket

  constructor(projectId: string, token: string, hocuspocusUrl: string) {
    this.ydoc = new Y.Doc()

    this.socket = new HocuspocusProviderWebsocket({
      url: hocuspocusUrl,           // 'ws://localhost:3001'
      WebSocketPolyfill: WebSocket, // Node.js ws polyfill
    })

    this.provider = new HocuspocusProvider({
      websocketProvider: this.socket,
      name: projectId,
      document: this.ydoc,
      token,                        // service JWT signed with AUTH_SECRET
    })

    this.provider.setAwarenessField('user', {
      name: AI_PEER.NAME,           // 'iTECify AI'
      color: AI_PEER.COLOR,         // '#8b5cf6'
      isAI: true,
    })
  }

  writeSuggestion(suggestion: AISuggestion): void {
    this.ydoc.transact(() => {
      const map = this.ydoc.getMap<AISuggestion>(YDOC_KEYS.AI_SUGGESTIONS)
      map.set(suggestion.id, suggestion)
    })
  }

  destroy(): void {
    this.provider.awareness?.setLocalState(null)
    this.provider.destroy()
    this.socket.destroy()
    this.ydoc.destroy()
  }
}
```

**Why this does not touch hocuspocus.ts:** AIPeer is a pure client. It authenticates through the existing `onAuthenticate` JWT hook without any server-side changes. The AI peer appears as a standard authenticated connection with awareness metadata that identifies it as non-human (`isAI: true`).

**Token for AIPeer:** `PeerManager` generates a JWT signed with `AUTH_SECRET` (loaded from process.env) using `jose`. The sub claim is a fixed sentinel such as `ai-service`. This mirrors the existing `/api/auth/ws-token` pattern from Dev 1. The token can be long-lived (24h) since it is a server-side service identity, not a user session.

---

## Integration Point 2: AI Routes Mount on Express (Port 3002)

**Constraint:** `apps/server/src/express.ts` belongs to Dev 2 and must not be restructured. Changes must be minimal, additive, and non-conflicting with the existing `registerSandboxSocket` call and pool/docker setup.

**The two-line change to express.ts:**

```typescript
// After existing imports at top of file:
import { createAIRouter } from './ai/routes'

// After existing app.get('/api/health', ...) line:
app.use('/api/ai', createAIRouter(io, peerManager))
```

The `createAIRouter(io, peerManager)` factory pattern directly mirrors `registerSandboxSocket(io, pool, docker)`. It receives the already-created `io` Server instance by injection — no globals, no module-level state.

The `PeerManager` instance is created in `express.ts` before the call, alongside the existing `pool` and `docker` instantiation:

```typescript
// In express.ts, alongside existing: const docker = new Docker() / const pool = new ContainerPool(docker)
import { PeerManager } from './ai/peer-manager'
const peerManager = new PeerManager()
```

This means express.ts gains three additive lines total (one import, one instantiation, one router mount), all before the existing error middleware.

**Route surface on port 3002:**

```
GET  /api/ai/status     -> { claude: 'available'|'unavailable', ollama: 'available'|'unavailable' }
POST /api/ai/suggest    -> { projectId, context } -> triggers PeerManager.handleSuggest()
GET  /ai-test           -> serves static ai-test.html for standalone testing
```

**Socket.io `ai:suggest` handler:** Registered inside `createAIRouter` (or a companion `registerAISocket(io, peerManager)` called from within it). The `ai:suggest` event is already declared in `ClientToServerEvents` and `ai:status` in `ServerToClientEvents` — both confirmed in `packages/shared/src/socket-events.ts`. No contract changes required.

---

## Integration Point 3: Frontend Observes Y.Map Independently of Monaco

**Constraint:** `CollaborativeEditor` uses `y-monaco` bound to `Y.Map('files')`. The AI panel must read `Y.Map('ai-suggestions')` without coupling to Monaco internals and without triggering Monaco re-renders.

**Solution:** `useAISuggestions(ydoc)` is a standalone hook that observes the `ai-suggestions` map independently. This is structurally identical to how `EditorShell.tsx` lines 107-129 already observe `Y.Array('fileTree')` for file tab management. Same pattern, different key.

```typescript
// apps/web/src/lib/ai/useAISuggestions.ts
import { useEffect, useState } from 'react'
import * as Y from 'yjs'
import { YDOC_KEYS } from '@itecify/shared'
import type { AISuggestion } from '@itecify/shared'

export function useAISuggestions(ydoc: Y.Doc): AISuggestion[] {
  const [suggestions, setSuggestions] = useState<AISuggestion[]>([])

  useEffect(() => {
    const yMap = ydoc.getMap<AISuggestion>(YDOC_KEYS.AI_SUGGESTIONS)

    const handler = () => {
      setSuggestions(Array.from(yMap.values()))
    }

    yMap.observe(handler)
    handler() // seed initial state on mount

    return () => yMap.unobserve(handler)
  }, [ydoc])

  return suggestions
}
```

Monaco is unaffected because it only binds to `Y.Text` instances inside `Y.Map('files')`. The observer on `Y.Map('ai-suggestions')` never touches Monaco models, ITextModel instances, or awareness decorations.

**EditorShell placeholder replacement:** The `div` at lines 254-259 of `EditorShell.tsx` (labeled `"AI Peer (coming soon)"`) is replaced with the composed AI panel. The `ydoc` and `socket` references already exist in scope — they are passed as props to the new components. No new state or hooks are needed at the EditorShell level.

---

## Integration Point 4: Y.doc.transact() for Safe Accept Flow

**Problem:** Accepting a suggestion requires two atomic writes: (1) update the `Y.Text` for the affected file in `Y.Map('files')`, and (2) mark the suggestion status as `'accepted'` in `Y.Map('ai-suggestions')`. Without wrapping both in `ydoc.transact()`, other peers observe two separate CRDT updates and may see an intermediate state.

**Pattern:**

```typescript
// Inside SuggestionPanel — accept handler
function acceptSuggestion(suggestion: AISuggestion, ydoc: Y.Doc): void {
  ydoc.transact(() => {
    // 1. Apply code change to the target file's Y.Text
    const filesMap = ydoc.getMap<Y.Text>(YDOC_KEYS.FILES)
    const ytext = filesMap.get(suggestion.file)
    if (ytext) {
      const currentContent = ytext.toString()
      const lines = currentContent.split('\n')
      const before = lines.slice(0, suggestion.lineStart).join('\n')
      const after = lines.slice(suggestion.lineEnd + 1).join('\n')
      const newContent = [before, suggestion.code, after].filter(Boolean).join('\n')
      // Replace entire content atomically within the transaction
      ytext.delete(0, ytext.length)
      ytext.insert(0, newContent)
    }

    // 2. Mark suggestion as accepted in Y.Map('ai-suggestions')
    const suggestionsMap = ydoc.getMap<AISuggestion>(YDOC_KEYS.AI_SUGGESTIONS)
    const existing = suggestionsMap.get(suggestion.id)
    if (existing) {
      suggestionsMap.set(suggestion.id, { ...existing, status: 'accepted' })
    }
  }, 'ai-accept') // origin tag allows observers to filter if needed
}
```

`ydoc.transact()` ensures Hocuspocus broadcasts the entire operation as one CRDT update message. All peers apply it atomically. Monaco's y-monaco binding automatically updates the editor model when `Y.Text` changes inside the transaction — no manual refresh needed.

**Reject flow is simpler:** Only update the suggestion status — no file write. Still wrap in `transact()` for consistency.

---

## Data Flow Paths

### Path A: AI Suggestion Generation (Socket-triggered)

```
Browser: ChatSidebar emits ai:suggest(projectId, context) via Socket.io to port 3002
  Server routes.ts: ai:suggest handler fires
  Server: io.to('project:' + projectId).emit('ai:status', 'thinking')
  Server: peerManager.getOrCreate(projectId) -> AIPeer (connects to port 3001 if new room)
  Server: aiService.generate(context) -> AnthropicProvider.stream() [AsyncGenerator]
  Server: io.to(...).emit('ai:status', 'streaming') as first chunk arrives
  Server: accumulate streamed chunks into suggestion object
  Server: AIPeer.writeSuggestion(suggestion) on stream completion
    AIPeer: ydoc.transact(() => { suggestionsMap.set(id, suggestion) })
    AIPeer: Y.js update propagated to Hocuspocus on port 3001
  Hocuspocus: broadcasts CRDT update to ALL connected peers including browser
  Browser: useAISuggestions() observer fires -> React re-render -> SuggestionPanel shows card
  Server: io.to(...).emit('ai:status', 'done')
```

### Path B: User Accepts Suggestion

```
Browser: User clicks "Accept" on suggestion card in SuggestionPanel
  Browser: acceptSuggestion(suggestion, ydoc) called
  Browser: ydoc.transact() writes to Y.Text(suggestion.file) and Y.Map('ai-suggestions')
  Browser: HocuspocusProvider on port 3001 propagates CRDT update
  Hocuspocus: broadcasts to all peers including AIPeer on server
  Browser (Monaco): y-monaco binding auto-updates editor model — no manual refresh needed
  Browser: useAISuggestions() observer fires -> card updates to 'accepted' state
```

### Path C: Provider Status Check (REST)

```
Browser: ModelSelector component mounts
  Browser: fetch('/api/ai/status') -> GET port 3002
  Server routes.ts: checks AIService provider health (Anthropic API key present + reachable, Ollama port open)
  Server: responds { claude: 'available', ollama: 'unavailable' }
  Browser: ModelSelector renders provider availability badges
```

---

## Build Order

The order below reflects hard compilation and runtime dependencies. Each step must be complete before the next begins.

### Step 1 — Shared Contract Extensions (packages/shared)

Extend `ai-types.ts` and `yjs-schema.ts` first. All server and frontend components import from `@itecify/shared`.

- Add `'claude-sonnet-4-20250514'` to `AIModel` union in `ai-types.ts`
- Add `explanation?: string` and `author?: string` to `AISuggestion` in `yjs-schema.ts`

Both changes are additive. Existing consumers (Dev 1 editor, Dev 2 sandbox) compile without modification since both fields are optional.

### Step 2 — AI Providers (apps/server/src/ai/providers/)

`claude.ts` and `ollama.ts` depend only on `@anthropic-ai/sdk` / `ollama` npm packages and the `AIModel` type from Step 1. No internal project dependencies. Build both together.

New packages to install:
```bash
cd apps/server && npm install @anthropic-ai/sdk ollama
```

### Step 3 — AIService (apps/server/src/ai/service.ts)

Depends on: AnthropicProvider, OllamaProvider (Step 2), `AIModel` from Step 1.

`AIService` owns the fallback orchestration: try Claude, on error or unavailability try Ollama, on both failures emit an error event. It must exist before `PeerManager` can call `generate()`.

### Step 4 — AIPeer (packages/ai-peer/src/peer.ts)

Depends on: `yjs`, `@hocuspocus/provider`, `ws`, `AISuggestion`, `YDOC_KEYS`, `AI_PEER` from `@itecify/shared` (Step 1).

Independent of `AIService` — `AIPeer` only writes to the Y.Doc. It does not call the AI API.

New packages to install:
```bash
cd packages/ai-peer && npm install yjs @hocuspocus/provider ws
cd packages/ai-peer && npm install -D @types/ws
cd apps/server && npm install ws
cd apps/server && npm install -D @types/ws
```

Note: `@hocuspocus/provider` may already be resolvable in apps/server via the existing `@hocuspocus/server` dependency. Verify with `npm ls @hocuspocus/provider` before adding explicitly; version must match `@hocuspocus/server` (currently ^3.4.4).

### Step 5 — PeerManager (apps/server/src/ai/peer-manager.ts)

Depends on: AIPeer (Step 4), AIService (Step 3).

`PeerManager` holds a `Map<projectId, AIPeer>` and implements `getOrCreate`, `destroy`, and `handleSuggest`. `handleSuggest` calls `AIService.generate()` and pipes the result into `AIPeer.writeSuggestion()`. This is the coordination layer that routes.ts calls.

### Step 6 — AI Routes (apps/server/src/ai/routes.ts)

Depends on: PeerManager (Step 5), AIService (Step 3), Socket.io `Server` type (already in express.ts).

Creates the Express Router. Registers REST handlers (`/status`, `/suggest`). Registers the `ai:suggest` Socket.io handler. Serves the test HTML page. The function signature is `createAIRouter(io: Server, peerManager: PeerManager): Router`.

### Step 7 — Mount Routes in express.ts (apps/server/src/express.ts)

**The only modification to Dev 2's file.** Three additive lines added after existing imports and before existing route declarations:

```typescript
import { createAIRouter } from './ai/routes'
import { PeerManager } from './ai/peer-manager'
const peerManager = new PeerManager()
// ... then after app.get('/api/health'):
app.use('/api/ai', createAIRouter(io, peerManager))
```

The existing `registerSandboxSocket`, `pool`, `docker`, `/api/health`, error middleware, and shutdown handlers are untouched.

### Step 8 — Frontend Hooks (apps/web/src/lib/ai/)

Depends on: `AISuggestion`, `YDOC_KEYS` from `@itecify/shared` (Step 1), Socket.io events (already in contracts).

`useAISuggestions.ts` — pure Y.Map observer hook, zero network.
`useAISocket.ts` — wraps `ai:suggest` emit and `ai:status` subscription on the socket already passed from EditorShell.

### Step 9 — AI Panel Components (apps/web/src/components/ai-panel/)

Depends on: hooks from Step 8, `AISuggestion` type, existing shadcn/ui components.

Build in order within this step:
1. `ModelSelector` (simplest — REST fetch only, no Y.js)
2. `SuggestionPanel` (Y.Map observer + transact accept/reject)
3. `ChatSidebar` (Socket.io + Zustand streaming state)

### Step 10 — EditorShell Integration (apps/web/src/components/editor/EditorShell.tsx)

Replace the placeholder `div` at lines 254-259 with the AI panel composition. The `ydoc` and `socket` references already exist in scope — pass them as props to new components. This is final wiring.

### Step 11 — Test Page (apps/server/test/ai-test.html)

Standalone HTML served by `GET /ai-test`. No React build step. Exercises all prior steps end-to-end: connects Socket.io to port 3002, emits `ai:suggest`, observes status events, connects y-websocket to port 3001, reads the `ai-suggestions` Y.Map. Write last as a full integration validation.

---

## Anti-Patterns to Avoid

### Anti-Pattern 1: Routing AI Suggestions Through Socket.io Instead of Y.js CRDT

**What goes wrong:** Emitting suggestion data as a Socket.io event instead of writing to `Y.Map('ai-suggestions')` via AIPeer.
**Why it happens:** Socket.io is already open; it seems simpler.
**Consequences:** Clients that join after the suggestion was created receive the Y.doc state from Hocuspocus but never receive the Socket.io event (it was already emitted). They see no suggestions. Offline/reconnect scenarios also break.
**Prevention:** AIPeer writes to `Y.Map('ai-suggestions')` via the CRDT. Socket.io carries only transient status events (`ai:status`: `thinking` / `streaming` / `done` / `error`) that have no persistence requirement.

### Anti-Pattern 2: Connecting AIPeer to Port 3002

**What goes wrong:** Attempting to route the AI peer's Y.doc connection through the Socket.io server.
**Why it happens:** Confusion about which port handles Y.js.
**Consequences:** Port 3002 does not speak the Y.js WebSocket binary protocol. Socket.io's Engine.IO framing intercepts the connection. CRDT messages are never delivered. The two-port architecture exists precisely because these protocols are binary-incompatible.
**Prevention:** AIPeer connects exclusively to port 3001 (Hocuspocus). This is the only correct path for Y.doc synchronization.

### Anti-Pattern 3: Importing hocuspocus.ts from express.ts or vice versa

**What goes wrong:** Attempting to share the Hocuspocus `Server` instance or Y.Doc state directly between server processes.
**Why it happens:** Wanting to inspect or mutate Y.Doc state from routes.ts.
**Consequences:** Hocuspocus and Express run as separate processes (`dev:hocuspocus` and `dev:express` scripts). There is no shared in-process state. An import creates a second Hocuspocus instance that would fight for port 3001.
**Prevention:** AIPeer connects to Hocuspocus as an external client over `ws://localhost:3001`, same as any browser. All Y.Doc writes must go through AIPeer.

### Anti-Pattern 4: Writing to Y.Doc Directly in routes.ts

**What goes wrong:** `routes.ts` holds a `Y.Doc` instance and writes to it directly instead of through `AIPeer`.
**Why it happens:** Trying to skip the AIPeer connection overhead.
**Consequences:** A Y.Doc created in routes.ts is an independent local document — it has no connection to Hocuspocus. Changes never propagate to other peers. The suggestion appears only in the routes.ts process memory and is lost on restart.
**Prevention:** All Y.Doc writes must flow through `AIPeer`, which is connected to Hocuspocus. Routes call `peerManager.getOrCreate(projectId).writeSuggestion(...)`.

### Anti-Pattern 5: Multiple Bare Y.Text Writes Without transact() in Accept Flow

**What goes wrong:** Calling `ytext.delete(0, n)` then `ytext.insert(0, newContent)` as separate CRDT operations without `ydoc.transact()`.
**Why it happens:** Not knowing that transact batches updates into one atomic message.
**Consequences:** Other peers receive two separate updates. A concurrent edit arriving between them interleaves with the partial state. The CRDT convergence algorithm resolves this but may produce unexpected merged content.
**Prevention:** Always use `ydoc.transact()` to group multi-step writes. This is the standard Y.js pattern. The origin tag (`'ai-accept'`) allows other observers to identify and filter the transaction if needed.

---

## Scalability Considerations

| Concern | At 10 rooms | At 100 rooms | At 1000 rooms |
|---------|-------------|--------------|----------------|
| AIPeer instances | 10 WebSocket connections to Hocuspocus — negligible | 100 connections — fine | PeerManager needs idle eviction: add TTL-based cleanup to the lazy map |
| AI API cost | Pay-per-use Anthropic — fine | Consider request queuing per room to prevent burst | Rate limiting per project, token budget tracking |
| Suggestion storage | SQLite via Hocuspocus — fine | SQLite I/O begins to bottleneck under high concurrent writes | Migrate to PostgreSQL Hocuspocus extension |
| Streaming state | Per-socket Zustand in browser — zero server state | Same | Same |

---

## Sources

Codebase direct inspection (confidence: HIGH):
- `/apps/server/src/express.ts` — confirms Socket.io wiring pattern and factory-by-injection
- `/apps/server/src/hocuspocus.ts` — confirms onAuthenticate JWT pattern; no changes needed
- `/apps/server/src/sandbox-socket.ts` — confirms `registerXSocket(io, ...)` factory pattern to follow
- `/apps/web/src/components/editor/EditorShell.tsx` — confirms ydoc/socket already in scope; placeholder at lines 254-259
- `/apps/web/src/lib/editor/useYjsProvider.ts` — confirms HocuspocusProvider client config and token callback
- `/packages/shared/src/socket-events.ts` — confirms `ai:suggest` and `ai:status` already in contracts
- `/packages/shared/src/yjs-schema.ts` — confirms `YDOC_KEYS.AI_SUGGESTIONS` key and `AISuggestion` shape
- `/packages/shared/src/constants.ts` — confirms `AI_PEER.NAME = 'iTECify AI'` and `AI_PEER.COLOR = '#8b5cf6'`

Library documentation (confidence: HIGH):
- [HocuspocusProvider — Tiptap Docs](https://tiptap.dev/docs/hocuspocus/provider/install)
- [HocuspocusProviderWebsocket supersedes WebsocketPolyfill option — GitHub Issue #582](https://github.com/ueberdosis/hocuspocus/issues/582)
- [y-websocket Node.js WebSocket polyfill pattern](https://github.com/yjs/y-websocket/blob/master/README.md)
- [@anthropic-ai/sdk streaming — Claude API Docs](https://platform.claude.com/docs/en/build-with-claude/streaming)
