# Phase 17: AIPeer, PeerManager, and Express AI Routes - Research

**Researched:** 2026-03-30
**Domain:** Y.js server-side peer, HocuspocusProvider awareness, PeerManager lifecycle, Express/Socket.io AI routes
**Confidence:** HIGH

## Summary

Phase 17 builds three tightly coupled server-side components: `AIPeer` (a HocuspocusProvider client), `PeerManager` (lifecycle manager with dedup and idle teardown), and Express/Socket.io route wiring. All decisions are locked via CONTEXT.md — no alternatives need researching.

The primary technical challenge is that `HocuspocusProvider` in version 3.4.4 uses the new shared-socket architecture: a single `HocuspocusProviderWebsocket` instance can be shared across multiple `HocuspocusProvider` instances for the same server, but for the AIPeer pattern one-socket-per-room is cleaner and simpler. The `ws` polyfill must be injected via `WebSocketPolyfill` on the `HocuspocusProviderWebsocket` config (not on `HocuspocusProvider` directly). Awareness is set via `provider.awareness.setLocalState(...)` after the provider connects — the `onSynced` callback is the safest place to set awareness state since it fires after the document is synced and the peer is confirmed connected.

The incremental Y.Doc write pattern (read-append-write inside `ydoc.transact()`) is safe and correct for this use case. The PeerManager promise-keyed dedup using `Map<string, Promise<AIPeer>>` prevents race conditions where two concurrent `ai:suggest` calls would spawn two AIPeer instances for the same room. The idle-room detection must watch the `HocuspocusProviderWebsocket` or the awareness map changes — the correct mechanism is to observe `provider.awareness` changes and filter out `isAI: true` entries.

**Primary recommendation:** Use `HocuspocusProviderWebsocket` with `WebSocketPolyfill: WebSocket` from `ws`, one socket per room, with `HocuspocusProvider` sharing that socket. Set awareness in `onSynced`. PeerManager holds the `io` reference and passes it through to `triggerSuggestion`.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** Destroy-while-streaming: flush partial code to `Y.Map("ai-suggestions")` with `status: 'done'`, then disconnect. No abort of the generator.
- **D-02:** Idle-room teardown: 30-second grace period after last human connection leaves. Cancel if human reconnects before timer fires.
- **D-03:** Human connection detection: watch Hocuspocus awareness updates, filter out entries where `isAI: true`. When filtered set drops to 0, start the 30-second timer.
- **D-04:** AIPeer auth: service JWT generated at server startup using `jose` `SignJWT`, signed with `AUTH_SECRET`, algorithm HS256, `sub: 'ai-service'`, no expiry.
- **D-05:** No changes to `hocuspocus.ts` `onAuthenticate` — the service JWT passes through the existing `jwtVerify` check.
- **D-06:** Incremental writes: on stream start write initial entry with `status: 'streaming'`, `code: ''`; on each token append token inside `ydoc.transact()`; on done set `status: 'done'`; on error or destroy set `status: 'done'` with whatever code accumulated.
- **D-07:** `suggestionId` = `crypto.randomUUID()`.
- **D-08:** `explanation` field stays empty in this phase.
- **D-09:** Update `ClientToServerEvents["ai:suggest"]` to `(payload: { projectId: string; prompt: string; fileKey: string }) => void`.
- **D-10:** No other `socket-events.ts` changes.
- **D-11:** Add `POST /api/ai/suggest` to `apps/server/src/routes/ai.router.ts`.
- **D-12:** Add `ai:suggest` Socket.io handler in new `apps/server/src/ai-socket.ts` via `registerAISocket` function.
- **D-13:** `ai:status` emitted to `io.to(projectId)`. Order: `thinking` → `streaming` → `done` (or `error`).
- **D-14:** Both HTTP route and Socket.io handler delegate to the same `triggerSuggestion(projectId, prompt, fileKey)` function.
- **D-15:** `AIPeer` in `packages/ai-peer/src/AIPeer.ts`, `PeerManager` in `packages/ai-peer/src/PeerManager.ts`, both exported from `packages/ai-peer/src/index.ts`.
- **D-16:** The Socket.io `io` instance is passed to `PeerManager` (or `triggerSuggestion`) — exact wiring is Claude's discretion.

### Claude's Discretion

- Whether `PeerManager` holds the `io` reference or whether `triggerSuggestion` receives it per-call
- Exact `AIPeer` constructor signature (options object vs positional args)
- Whether to create a `packages/ai-peer/src/peer/` subdirectory or keep files flat in `src/`
- Error handling granularity within `triggerSuggestion` (retry on `AIProviderError.retryable` or just emit `error` status)

### Deferred Ideas (OUT OF SCOPE)

- Live in-code AI blocks (future phase)
- `explanation` field population via `explainPrompt` (Phase 18)
- Retry-on-rate-limit inside `triggerSuggestion`
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| PEER-01 | AIPeer connects to Hocuspocus as server-side Y.js client using `HocuspocusProviderWebsocket` with `ws` polyfill, sets awareness state `{ name: 'iTECify AI', color: '#8b5cf6', isAI: true }` in `onConnect`/`onSynced`, appears in awareness map | HocuspocusProvider confirmed in v3.4.4 with WebSocketPolyfill support; awareness.setLocalState() API verified |
| PEER-02 | Accept flow applies suggestion code to target Y.Text file at correct character offset inside `ydoc.transact()`; reject updates suggestion status to `'rejected'` | Y.Doc transaction API confirmed; AISuggestion shape verified in yjs-schema.ts |
| PEER-03 | Server creates at most one AIPeer per active project room using promise-keyed `Map<string, Promise<AIPeer>>`; idle peers destroyed when no human connections remain | Promise-keyed dedup pattern researched; awareness-based human detection confirmed via awareness.getStates() |
| PEER-04 | `ai:suggest` Socket.io + `POST /api/ai/suggest` HTTP both accept `{ projectId, prompt, fileKey }`, return `{ suggestionId }`, emit `ai:status` events in order to room | Express router pattern confirmed from existing ai.router.ts; Socket.io room emit pattern confirmed from sandbox-socket.ts |
</phase_requirements>

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@hocuspocus/provider` | 3.4.4 (installed) | Server-side Y.js WebSocket client connecting to Hocuspocus | Already in `packages/ai-peer/package.json`; official Hocuspocus client |
| `ws` | 8.20.0 (installed) | WebSocket polyfill for Node.js environment | Already in `packages/ai-peer/package.json`; required since HocuspocusProvider was built for browser |
| `yjs` | 13.6.30 (installed) | Y.Doc, Y.Map, Y.Text, transact() | Already in `packages/ai-peer/package.json` |
| `jose` | 6.2.2 (installed in server) | `SignJWT` for service JWT generation at startup | Already in `apps/server/package.json`; ESM-only, works via tsx |
| `crypto` | Node built-in | `crypto.randomUUID()` for suggestionId | Node 22 built-in, no install needed |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `socket.io` | 4.8.3 (installed in server) | `io.to(projectId).emit('ai:status', ...)` | Already wired in express.ts |
| `@itecify/shared` | workspace | `AISuggestion`, `AwarenessState`, `AI_PEER`, `YDOC_KEYS`, socket event types | All shared types live here |
| `@itecify/ai-peer` | workspace | `AnthropicProvider`, `AIProviderError`, prompts | Phase 16 outputs consumed here |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `HocuspocusProviderWebsocket` + `HocuspocusProvider` | `openDirectConnection()` | `openDirectConnection()` bypasses auth/sync protocol and has undocumented concurrency behavior (noted as concern in STATE.md) — do not use |
| Promise-keyed Map for dedup | Mutex/lock library | Promise-keyed Map is zero-dependency and sufficient for single-process Node.js |

**Installation:** No new packages required — all dependencies already installed in `packages/ai-peer` and `apps/server`.

## Architecture Patterns

### Recommended Project Structure

```
packages/ai-peer/src/
├── AIPeer.ts          # HocuspocusProvider wrapper + streaming write logic
├── PeerManager.ts     # Promise-keyed lifecycle manager + idle teardown
├── index.ts           # Re-exports AIPeer, PeerManager alongside Phase 16 exports
├── providers/
│   └── anthropic.ts   # (Phase 16, unchanged)
└── prompts.ts         # (Phase 16, unchanged)

apps/server/src/
├── ai-socket.ts       # registerAISocket() — mirrors sandbox-socket.ts structure
├── routes/
│   └── ai.router.ts   # Add POST /api/ai/suggest (GET /status already exists)
└── express.ts         # Add registerAISocket(io, peerManager) call
```

### Pattern 1: HocuspocusProviderWebsocket + HocuspocusProvider for server-side peer

**What:** Create a `HocuspocusProviderWebsocket` with `WebSocketPolyfill: WebSocket` (imported from `ws`), then attach a `HocuspocusProvider` to it. Set awareness in `onSynced` (fires after initial sync, meaning the document is ready and the connection is authenticated).

**When to use:** Every `AIPeer` construction — one socket+provider pair per room.

**Key facts verified from source:**
- `HocuspocusProviderWebsocket` accepts `{ url, WebSocketPolyfill }` in config
- `HocuspocusProvider` accepts `{ websocketProvider, name, token, document, onSynced, onConnect, onAwarenessUpdate }` in config
- If no `websocketProvider` is passed, `HocuspocusProvider` creates its own socket internally (`manageSocket = true`) — for AIPeer pass one explicitly
- `provider.awareness` is accessible as a property; `setLocalState(state)` sets the local awareness entry
- `provider.destroy()` calls `removeAwarenessStates`, `awareness.destroy()`, `detach()`, and (if `manageSocket`) `websocketProvider.destroy()`

**Example:**
```typescript
// Source: verified from node_modules/@hocuspocus/provider/dist/hocuspocus-provider.cjs
import { HocuspocusProvider, HocuspocusProviderWebsocket } from '@hocuspocus/provider'
import WebSocket from 'ws'
import * as Y from 'yjs'

const wsProvider = new HocuspocusProviderWebsocket({
  url: 'ws://localhost:3001',
  WebSocketPolyfill: WebSocket as unknown as typeof globalThis.WebSocket,
})

const ydoc = new Y.Doc()

const provider = new HocuspocusProvider({
  websocketProvider: wsProvider,
  name: projectId,           // room name = projectId (no prefix per STATE.md pending confirmation)
  token: serviceJwt,
  document: ydoc,
  onSynced() {
    provider.awareness.setLocalState({
      name: AI_PEER.NAME,   // 'iTECify AI'
      color: AI_PEER.COLOR, // '#8b5cf6'
      isAI: true,
    })
  },
})
```

### Pattern 2: Promise-keyed dedup in PeerManager

**What:** Store `Map<string, Promise<AIPeer>>` — the key is `projectId`. When a request arrives, check if a promise already exists. If yes, `await` the existing promise (don't create a new peer). If no, create a new promise, store it, resolve on connect.

**When to use:** Any `getOrCreate(projectId)` call from `triggerSuggestion`.

**Example:**
```typescript
// Source: pattern derived from CONTEXT.md D-03, REQUIREMENTS.md PEER-03
class PeerManager {
  private peers = new Map<string, Promise<AIPeer>>()

  async getOrCreate(projectId: string): Promise<AIPeer> {
    const existing = this.peers.get(projectId)
    if (existing) return existing

    const peerPromise = AIPeer.connect(projectId, this.serviceJwt)
    this.peers.set(projectId, peerPromise)

    peerPromise.catch(() => {
      this.peers.delete(projectId)  // clean up on connection failure
    })

    return peerPromise
  }
}
```

### Pattern 3: Idle-room human detection via awareness

**What:** Watch `provider.awareness` for changes. The awareness map contains ALL connected clients (human + AI). Filter out entries where state has `isAI: true`. When the filtered count drops to 0, start a 30-second timer. Cancel timer if count goes above 0 before it fires.

**Key API:** `provider.awareness.getStates()` returns `Map<number, object>` — clientID → state. The `onAwarenessChange` callback on `HocuspocusProvider` fires on every awareness update.

**Important:** The AI peer itself is in the awareness map with `isAI: true` — must be excluded from human count.

**Example:**
```typescript
// Source: awareness API verified from hocuspocus-provider.cjs lines 1960-1963
provider.awareness.on('change', () => {
  const states = provider.awareness.getStates()
  const humanCount = Array.from(states.values())
    .filter(state => !state.isAI)
    .length

  if (humanCount === 0) {
    startIdleTimer(projectId)
  } else {
    cancelIdleTimer(projectId)
  }
})
```

### Pattern 4: Incremental Y.Map write for streaming suggestion

**What:** On stream start, create the AISuggestion entry with `code: ''` and `status: 'streaming'`. On each token, read current entry, append token to `code`, write back — all inside `ydoc.transact()`. On done, set `status: 'done'`.

**Key constraint:** `Y.Map.set()` replaces the value atomically. For the `AISuggestion` object stored at the `suggestionId` key, each token update requires reading the current object and writing a new object with the token appended. The entire read-modify-write for each token should be wrapped in `ydoc.transact()`.

**Example:**
```typescript
// Source: Y.js transact API + CONTEXT.md D-06
const suggestionsMap = ydoc.getMap<AISuggestion>(YDOC_KEYS.AI_SUGGESTIONS)

// On stream start
ydoc.transact(() => {
  suggestionsMap.set(suggestionId, {
    id: suggestionId,
    file: fileKey,
    lineStart: 0,
    lineEnd: 0,
    code: '',
    model: 'claude-sonnet-4-6',
    timestamp: Date.now(),
    status: 'streaming',
    author: 'ai-service',
  })
})

// On each token
ydoc.transact(() => {
  const current = suggestionsMap.get(suggestionId)!
  suggestionsMap.set(suggestionId, { ...current, code: current.code + token })
})

// On done
ydoc.transact(() => {
  const current = suggestionsMap.get(suggestionId)!
  suggestionsMap.set(suggestionId, { ...current, status: 'done' })
})
```

### Pattern 5: registerAISocket mirrors registerSandboxSocket

**What:** A function `registerAISocket(io, peerManager)` that calls `io.on('connection', socket => { socket.on('ai:suggest', ...) })`. Delegates to `triggerSuggestion`. The room join pattern uses `io.to(projectId)` (not `io.to('project:' + projectId)` — note: sandbox-socket uses `project:${projectId}` as the room name; verify which room key the AI suggestion should use).

**Room naming clarification:** `sandbox-socket.ts` uses `const room = 'project:${projectId}'` and joins via `socket.join(room)`. For AI events, `ai:status` should be scoped to the same room if AI clients join the same room, or directly to `projectId` — per D-13 the decision is `io.to(projectId)`. The planner should emit to `projectId` directly as specified in CONTEXT.md D-13.

### Pattern 6: Service JWT generation at startup

**What:** Generate a JWT once at server startup using `jose` `SignJWT`. Reuse for all `AIPeer` connections.

**Example:**
```typescript
// Source: jose ESM import verified working, hocuspocus.ts uses same AUTH_SECRET pattern
import { SignJWT } from 'jose'

async function createServiceJwt(): Promise<string> {
  const secret = new TextEncoder().encode(process.env.AUTH_SECRET!)
  return new SignJWT({ sub: 'ai-service' })
    .setProtectedHeader({ alg: 'HS256' })
    .sign(secret)
}
// No setExpirationTime() — process-lifetime token per D-04
```

### Pattern 7: triggerSuggestion shared function

**What:** A single `async function triggerSuggestion(projectId, prompt, fileKey, io, peerManager)` called by both HTTP route and Socket.io handler. Returns `suggestionId`. Emits `ai:status` events to `io.to(projectId)`. Runs the stream asynchronously (fire-and-forget from caller perspective).

**Example:**
```typescript
// Source: CONTEXT.md D-11, D-13, D-14
async function triggerSuggestion(
  projectId: string,
  prompt: string,
  fileKey: string,
  io: Server<ClientToServerEvents, ServerToClientEvents>,
  peerManager: PeerManager,
): Promise<string> {
  const suggestionId = crypto.randomUUID()
  io.to(projectId).emit('ai:status', projectId, 'thinking')

  // Fire-and-forget — caller gets suggestionId immediately
  ;(async () => {
    try {
      const peer = await peerManager.getOrCreate(projectId)
      io.to(projectId).emit('ai:status', projectId, 'streaming')
      await peer.streamSuggestion(suggestionId, prompt, fileKey)
      io.to(projectId).emit('ai:status', projectId, 'done')
    } catch {
      io.to(projectId).emit('ai:status', projectId, 'error')
    }
  })().catch(() => {})

  return suggestionId
}
```

### Anti-Patterns to Avoid

- **Using `openDirectConnection()`:** Bypasses auth and sync protocol; has undocumented concurrent write behavior. Use `HocuspocusProvider` + `HocuspocusProviderWebsocket` instead.
- **Setting awareness before `onSynced`:** The awareness message may not reach other peers if the connection hasn't completed initial sync. Set awareness in `onSynced`, not `onConnect`.
- **Storing `AIPeer` instances directly in the Map (not promises):** This creates a window between "peer started connecting" and "peer in map" where a second concurrent request spawns a duplicate. Store the `Promise<AIPeer>` before the async work begins.
- **Forgetting to delete the map entry on connection failure:** If the `AIPeer.connect()` promise rejects, the stale promise stays in the map and all subsequent requests for that room will get a rejected promise. Always `.catch(() => peers.delete(projectId))` on the stored promise.
- **Emitting `ai:status` after the peer is already destroyed:** The fire-and-forget async stream should check if the suggestion was interrupted by destroy-while-streaming (D-01) and not emit a second `done` after destroy has already done so.
- **Not filtering own `isAI: true` entry from human count:** The AIPeer itself registers in awareness with `isAI: true`. Without filtering, human count never drops to 0, so idle teardown never fires.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| WebSocket reconnect + backoff | Custom reconnect loop | `HocuspocusProviderWebsocket` built-in | Has exponential backoff, jitter, configurable delays out of the box |
| Y.js document sync protocol | Custom sync | `HocuspocusProvider` | Handles SyncStep1/SyncStep2/awareness protocol encoding |
| JWT signing | Custom HMAC | `jose` `SignJWT` | Already in server deps; handles header encoding, payload encoding, HMAC correctly |
| UUID generation | Custom ID | `crypto.randomUUID()` | Node 22 built-in; cryptographically secure, no dependencies |

**Key insight:** The Y.js sync protocol has multiple message types (SyncStep1, SyncStep2, Update, Awareness). Never implement these manually — let HocuspocusProvider handle the wire protocol.

## Runtime State Inventory

Step 2.5: SKIPPED — this is a greenfield feature phase, not a rename/refactor/migration. No existing runtime state with old strings to update.

## Common Pitfalls

### Pitfall 1: AISuggestion Shape Mismatch

**What goes wrong:** `AISuggestion` in `yjs-schema.ts` has `file: string` (not `fileKey: string`), `lineStart: number`, and `lineEnd: number`. These fields are required (not optional). Streaming writes that omit `lineStart`/`lineEnd` will violate the TypeScript type.

**Why it happens:** The CONTEXT.md uses `fileKey` as the parameter name but the stored shape uses `file`. The writer stores `file: fileKey` — the parameter is named `fileKey` but the stored field is `file`.

**How to avoid:** On stream start, set `file: fileKey` (not `fileKey: fileKey`), and set `lineStart: 0, lineEnd: 0` as placeholders (since Phase 17 doesn't compute line numbers).

**Warning signs:** TypeScript errors on `suggestionsMap.set(suggestionId, {...})` if the object doesn't match `AISuggestion`.

### Pitfall 2: jose ESM in CommonJS Server

**What goes wrong:** `apps/server` uses `"module": "CommonJS"` in tsconfig. `jose` is ESM-only. Static `import` works in TypeScript source (tsx handles ESM interop at runtime) but direct `require('jose')` in plain JS would fail.

**Why it happens:** Node.js CommonJS cannot `require()` ESM packages.

**How to avoid:** Use `import { SignJWT } from 'jose'` (TypeScript import syntax). The `tsx` runner resolves this correctly. Do NOT use `require('jose')` or dynamic `import()` workarounds — the existing pattern in `hocuspocus.ts` (`import { jwtVerify } from 'jose'`) already confirms this works.

**Warning signs:** `ERR_REQUIRE_ESM` at runtime — but only if someone tries to `require` rather than `import`.

### Pitfall 3: Destroy-While-Streaming Race — Double `done` Status Write

**What goes wrong:** If `destroy()` is called while the stream generator loop is still running, both the destroy path and the stream completion path may attempt to write `status: 'done'`. The second write is a no-op data-wise but creates confusing log output.

**Why it happens:** The async stream loop and the destroy path are both modifying the same `suggestionsMap` entry.

**How to avoid:** Use a `destroyed` flag on `AIPeer`. Check it before writing the final `status: 'done'` in the stream loop. The destroy path sets the flag and writes `done` first; the stream loop checks the flag and skips if already set.

**Warning signs:** Two `status: 'done'` writes to the same `suggestionId` visible in debug logs.

### Pitfall 4: Idle Timer Not Cancelled on Peer Reuse

**What goes wrong:** A 30-second idle timer is started when humans leave. A human reconnects but the timer was stored for the wrong project or the timer reference was lost. Timer fires and destroys an active peer.

**Why it happens:** Timer references stored in instance state or as loose variables are easy to lose when passing through async code paths.

**How to avoid:** Store idle timer handles in `PeerManager` alongside the peer promise: `Map<string, ReturnType<typeof setTimeout>>`. Cancel by `projectId` key before setting a new timer.

**Warning signs:** Peer gets destroyed while a user is actively in the room; AI presence disappears unexpectedly.

### Pitfall 5: Socket.io Room Naming Inconsistency

**What goes wrong:** `sandbox-socket.ts` uses room key `'project:' + projectId`. If `ai:status` is emitted to `io.to(projectId)` (per D-13) but Socket.io clients have joined the room as `'project:' + projectId`, the events are never received.

**Why it happens:** CONTEXT.md D-13 says emit to `io.to(projectId)` — this is the room key, not the projectId bare string. Review whether the frontend joins the Socket.io room as `projectId` or `'project:' + projectId`.

**How to avoid:** Verify in `express.ts` or the frontend Socket.io connection code what room key clients are joined to. The `sandbox-socket.ts` pattern uses `socket.join('project:' + projectId)`. Check whether AI socket clients should join the same room or a different one. If using the same room, emit to `io.to('project:' + projectId)`.

**Warning signs:** `ai:status` events emitted but never received by any client.

### Pitfall 6: HocuspocusProvider `ws` WebSocketPolyfill Type Mismatch

**What goes wrong:** TypeScript complains that `WebSocket` from `ws` doesn't match the `typeof globalThis.WebSocket` expected by `WebSocketPolyfill`.

**Why it happens:** The `ws` package's `WebSocket` class is not identical in type to the browser `WebSocket`.

**How to avoid:** Cast: `WebSocketPolyfill: WebSocket as unknown as typeof globalThis.WebSocket`. This is the standard pattern for Node.js HocuspocusProvider usage. Or use `// @ts-ignore` on the line.

**Warning signs:** TypeScript error `Type 'typeof WebSocket' is not assignable to type 'typeof WebSocket'` (confusingly same name).

## Code Examples

### Service JWT generation (startup, reused across all AIPeer connections)

```typescript
// Source: jose ESM verified working; AUTH_SECRET pattern from hocuspocus.ts
import { SignJWT } from 'jose'

export async function createServiceJwt(): Promise<string> {
  const secret = new TextEncoder().encode(process.env.AUTH_SECRET!)
  return new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject('ai-service')
    .sign(secret)
  // No expiry — process-lifetime token per D-04
}
```

### AIPeer constructor minimum viable interface

```typescript
// Source: HocuspocusProvider API verified from dist file
import { HocuspocusProvider, HocuspocusProviderWebsocket } from '@hocuspocus/provider'
import WebSocket from 'ws'
import * as Y from 'yjs'
import { YDOC_KEYS, AI_PEER } from '@itecify/shared'

export class AIPeer {
  readonly ydoc: Y.Doc
  private provider: HocuspocusProvider
  private wsProvider: HocuspocusProviderWebsocket
  private _destroyed = false

  private constructor(
    readonly projectId: string,
    provider: HocuspocusProvider,
    wsProvider: HocuspocusProviderWebsocket,
    ydoc: Y.Doc,
  ) {
    this.ydoc = ydoc
    this.provider = provider
    this.wsProvider = wsProvider
  }

  static connect(projectId: string, serviceJwt: string): Promise<AIPeer> {
    return new Promise((resolve, reject) => {
      const ydoc = new Y.Doc()
      const wsProvider = new HocuspocusProviderWebsocket({
        url: `ws://localhost:${PORTS.HOCUSPOCUS}`,
        WebSocketPolyfill: WebSocket as unknown as typeof globalThis.WebSocket,
      })
      const provider = new HocuspocusProvider({
        websocketProvider: wsProvider,
        name: projectId,
        token: serviceJwt,
        document: ydoc,
        onSynced() {
          provider.awareness.setLocalState({
            name: AI_PEER.NAME,
            color: AI_PEER.COLOR,
            isAI: true,
          })
          resolve(new AIPeer(projectId, provider, wsProvider, ydoc))
        },
        onAuthenticationFailed() {
          reject(new Error(`AIPeer auth failed for room ${projectId}`))
        },
      })
    })
  }

  get destroyed(): boolean { return this._destroyed }

  destroy(): void {
    this._destroyed = true
    this.provider.destroy()
    // wsProvider.destroy() is called by provider.destroy() when manageSocket=false
    // but we passed websocketProvider explicitly so manageSocket=false; call manually:
    this.wsProvider.destroy()
  }
}
```

### Shared socket event type update

```typescript
// Source: CONTEXT.md D-09; current value in packages/shared/src/socket-events.ts line 15
// Change FROM:
'ai:suggest': (projectId: string, context: string) => void
// Change TO:
'ai:suggest': (payload: { projectId: string; prompt: string; fileKey: string }) => void
```

Note: `AISocketEvents` interface (line 18-21 in socket-events.ts) also needs the same update for consistency.

### Express route addition

```typescript
// Source: existing ai.router.ts pattern; CONTEXT.md D-11
aiRouter.post('/suggest', async (req, res) => {
  const { projectId, prompt, fileKey } = req.body as {
    projectId: string
    prompt: string
    fileKey: string
  }
  const suggestionId = await triggerSuggestion(projectId, prompt, fileKey, io, peerManager)
  res.json({ suggestionId })
})
```

### registerAISocket structure (mirrors sandbox-socket.ts)

```typescript
// Source: sandbox-socket.ts structure; CONTEXT.md D-12
import { Server } from 'socket.io'
import type { ServerToClientEvents, ClientToServerEvents } from '@itecify/shared'
import type { PeerManager } from '@itecify/ai-peer'

export function registerAISocket(
  io: Server<ClientToServerEvents, ServerToClientEvents>,
  peerManager: PeerManager,
): void {
  io.on('connection', (socket) => {
    socket.on('ai:suggest', async ({ projectId, prompt, fileKey }) => {
      const suggestionId = await triggerSuggestion(projectId, prompt, fileKey, io, peerManager)
      socket.emit('ai:status', projectId, 'thinking') // already emitted by triggerSuggestion
      // suggestionId returned via ack if needed — or client reads from Y.Map
    })
  })
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `HocuspocusProvider` manages its own WebSocket | Separate `HocuspocusProviderWebsocket` + `HocuspocusProvider` pair | Hocuspocus 3.x | Multiple providers can share one socket; for AIPeer use separate socket per room |
| `onConnect` for awareness | `onSynced` for awareness | Hocuspocus 3.x | `onSynced` fires after full document sync ensuring awareness propagates correctly |

**Deprecated/outdated:**

- `provider.disconnect()`: Deprecated in Hocuspocus 3.x — emits a console warning. Use `websocketProvider.disconnect()` or `provider.destroy()` instead. The `destroy()` method is the correct teardown path.
- Single-constructor `HocuspocusProvider({ url, ... })`: Still works (it creates `HocuspocusProviderWebsocket` internally with `manageSocket = true`) but for `AIPeer` where you need explicit control, pass `websocketProvider` explicitly.

## Open Questions

1. **Hocuspocus room name is literally the projectId string**
   - What we know: STATE.md pending todo says "confirm with Dev 1 that Hocuspocus room name is literally the projectId string (no prefix/suffix)"
   - What's unclear: `onLoadDocument` in `hocuspocus.ts` uses `documentName` directly as the room key; frontend `HocuspocusProvider` uses `name: projectId` (from Phase 07 patterns); this strongly implies room = projectId bare string
   - Recommendation: Proceed with room name = projectId bare string. If Dev 1 has added a prefix, the AIPeer connection will authenticate but sync to the wrong room.

2. **Socket.io room key: `projectId` vs `'project:' + projectId`**
   - What we know: `sandbox-socket.ts` line 63 uses `const room = 'project:${projectId}'`; CONTEXT.md D-13 says emit to `io.to(projectId)`
   - What's unclear: Whether the AI socket handler should use the same `'project:' + projectId` room key as sandbox, or the bare `projectId` as specified in D-13
   - Recommendation: D-13 is the locked decision — use `io.to(projectId)`. If the frontend Socket.io client joins via `projectId` (not `project:projectId`), this is correct. The planner should include a verification step to confirm the frontend join key matches.

3. **`manageSocket` behavior when passing explicit `websocketProvider`**
   - What we know: Source code shows `manageSocket = false` when `websocketProvider` is in config; `destroy()` only calls `wsProvider.destroy()` if `manageSocket = true`
   - What's unclear: When AIPeer.destroy() is called, must it manually call both `provider.destroy()` AND `wsProvider.destroy()`?
   - Recommendation: Yes — call both explicitly. `provider.destroy()` tears down the Y.js layer; `wsProvider.destroy()` closes the WebSocket. The code example above reflects this.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| `@hocuspocus/provider` | AIPeer | ✓ | 3.4.4 | — |
| `ws` | AIPeer WebSocket polyfill | ✓ | 8.20.0 | — |
| `yjs` | Y.Doc operations | ✓ | 13.6.30 | — |
| `jose` | Service JWT generation | ✓ | 6.2.2 (in server) | — |
| Hocuspocus server (port 3001) | AIPeer connection | Runtime | N/A | Must be running; no fallback |
| `ANTHROPIC_API_KEY` env var | AnthropicProvider.generate() | Runtime | N/A | `/api/ai/status` returns `unavailable` |
| `AUTH_SECRET` env var | Service JWT signing | Runtime | N/A | Server crashes on startup if absent |

**Missing dependencies with no fallback:** None at install time. Runtime dependencies (Hocuspocus port 3001, AUTH_SECRET) must be present but are guaranteed by the dev environment setup.

## Sources

### Primary (HIGH confidence)

- Verified from `node_modules/@hocuspocus/provider/dist/hocuspocus-provider.cjs` (lines 1900-2200) — `HocuspocusProvider` constructor options, `destroy()` implementation, awareness API, `manageSocket` behavior
- Verified from `apps/server/src/hocuspocus.ts` — `jwtVerify` with `AUTH_SECRET`, `algorithms: ['HS256']`, `sub` claim as `userId`
- Verified from `apps/server/src/sandbox-socket.ts` — `registerSandboxSocket` pattern, `io.to(room).emit()`, `socket.join(room)` pattern
- Verified from `apps/server/src/express.ts` — `io` instance, `app.use('/api/ai', aiRouter)` already wired, `registerSandboxSocket` call pattern
- Verified from `apps/server/src/routes/ai.router.ts` — existing router structure, `aiRouter` export
- Verified from `packages/shared/src/yjs-schema.ts` — `AISuggestion` shape, `AwarenessState` interface, `YDOC_KEYS`
- Verified from `packages/shared/src/socket-events.ts` — current `ai:suggest` signature to update, `ai:status` signature already correct
- Verified from `packages/shared/src/constants.ts` — `AI_PEER.NAME`, `AI_PEER.COLOR`, `PORTS.HOCUSPOCUS`
- Verified from `packages/ai-peer/package.json` — `@hocuspocus/provider`, `ws`, `yjs`, `@anthropic-ai/sdk` already installed
- Verified from `apps/server/package.json` — `jose` already installed

### Secondary (MEDIUM confidence)

- jose ESM interop with tsx/CommonJS server: verified by observing `import { jwtVerify } from 'jose'` already works in `hocuspocus.ts` (same CommonJS server context)

### Tertiary (LOW confidence)

- Awareness-before-sync timing: MEDIUM confidence based on source code inspection showing `onSynced` fires after document sync is complete; no official documentation confirming timing guarantees for awareness propagation

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all libraries installed, versions confirmed from package.json
- Architecture: HIGH — HocuspocusProvider API verified from source; patterns derived from locked decisions
- Pitfalls: HIGH for known pitfalls (type mismatch, ESM, room naming); MEDIUM for timing edge cases
- PEER-02 (accept/reject flow): MEDIUM — the Y.Doc transact pattern is straightforward but the "re-read offset at apply-time" behavior (mentioned in REQUIREMENTS.md) is a Phase 18 concern; Phase 17 only writes to ai-suggestions map, not to Y.Text files directly

**Research date:** 2026-03-30
**Valid until:** 2026-04-30 (stable library versions; Hocuspocus 3.x API unlikely to change)
