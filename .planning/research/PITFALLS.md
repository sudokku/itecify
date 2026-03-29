# Pitfalls Research — v1.2 AI Peer Integration

**Domain:** Real-time collaborative AI-powered coding sandbox — AI Peer milestone
**Researched:** 2026-03-29
**Confidence:** HIGH (verified against Hocuspocus GitHub issues, Anthropic official API docs, Yjs docs, Ollama issue tracker, Socket.io source, and Zustand GitHub discussions)

> Previous PITFALLS.md covered v1.1 (Hocuspocus + Monaco + NextAuth). Those pitfalls remain valid — this file adds pitfalls SPECIFIC to the AI peer integration milestone. Do not delete the v1.1 entries; they apply to the foundation this milestone builds on.

---

## Scope

This milestone adds:
- `@itecify/ai-peer` package: `AIPeer` class (server-side `HocuspocusProvider` connecting to port 3001), `PeerManager` (lazy per-room lifecycle)
- AI service layer: Claude streaming via `@anthropic-ai/sdk`, Ollama NDJSON fallback
- Writing to `Y.Map("ai-suggestions")` from the server-side Y.Doc peer
- `Y.doc.transact()` to apply accepted suggestions to `Y.Text`
- Express routes + `ai:status` Socket.io broadcast on port 3002
- SSE streaming from Express to the frontend
- Zustand store for ephemeral chat messages (ChatSidebar)
- AIPeer awareness state visible in Hocuspocus presence

---

## Critical Pitfalls

### Pitfall 1: Server-Side HocuspocusProvider — URL and Parameters Are Silently Ignored

**What goes wrong:**
When creating a server-side `HocuspocusProvider` in Node.js using the `websocketProvider` pattern (the current recommended API since `@hocuspocus/provider` v3), the `url` and `parameters` passed to `HocuspocusProvider` are silently ignored. The AIPeer connects to the default URL (`localhost`) instead of `localhost:3001`, failing to join the correct room. No error is thrown — the provider connects to whatever URL the `HocuspocusProviderWebsocket` was initialized with, not the one passed to `HocuspocusProvider`.

The two-step pattern is:

```typescript
// WRONG — url on provider is ignored when websocketProvider is provided
const provider = new HocuspocusProvider({
  websocketProvider: socketInstance,
  url: 'ws://localhost:3001',   // SILENTLY IGNORED
  name: roomName,
  token: jwtToken,
})

// CORRECT — url must be on HocuspocusProviderWebsocket
const socket = new HocuspocusProviderWebsocket({
  WebSocketPolyfill: require('ws'),
  url: 'ws://localhost:3001',   // url lives here
})
const provider = new HocuspocusProvider({
  websocketProvider: socket,
  name: roomName,
  token: jwtToken,
})
```

**Why it happens:**
The API changed in v2 → v3: all connection properties moved to `HocuspocusProviderWebsocket`. The maintainer confirmed: "all methods related to the connection itself have been moved to the websocket." No deprecation warning is emitted for the ignored `url` on the provider level. Documentation for the new pattern was underdocumented (tracked in ueberdosis/hocuspocus#582).

**Consequences:**
AIPeer silently connects to wrong host or fails to connect. `Y.Map("ai-suggestions")` is written to a different in-memory doc that no client observes. No error surfaces in logs unless the connection itself fails.

**Prevention:**
- In the AIPeer constructor, always initialize `HocuspocusProviderWebsocket` first with the full `url`, passing `WebSocketPolyfill: ws` for Node.js.
- Log the resolved connection URL on provider `onConnect` and assert it matches `PORTS.HOCUSPOCUS`.
- Integration test: after `AIPeer.connect()`, assert `provider.document !== null` and the room name matches.

**Phase:** AIPeer class implementation (first phase of this milestone). Get this right in the initial skeleton — wrong connection topology causes every downstream test to produce false negatives.

---

### Pitfall 2: AIPeer Appears as Ghost in Hocuspocus Presence — Awareness Never Cleared on Destroy

**What goes wrong:**
When `PeerManager` destroys an `AIPeer` (room goes idle, all humans leave), the server-side `HocuspocusProvider.destroy()` call does not guarantee awareness state is cleared before the WebSocket closes. Other connected clients see the "iTECify AI" presence avatar lingering for up to 30 seconds after the peer is gone. Worse: if `AIPeer.destroy()` is called while a streaming request is in-flight, the provider is destroyed but the AsyncGenerator is still running, and its eventual `Y.Map.set()` call executes on a destroyed doc — throwing a silent uncaught exception on the server.

A related issue: the server-side `AIPeer` generates a new `clientId` every time it reconnects (Y.js assigns a random clientId per Y.Doc instance). This means presence avatars multiply if the AIPeer reconnects without the frontend refreshing its awareness state cache. The avatar count grows by one per reconnect until the 30-second timeout clears stale entries.

**Why it happens:**
`provider.awareness.setLocalState(null)` must be called explicitly before `provider.destroy()`. Unlike browser-side providers, there is no `beforeunload` event on a server peer. Y.js assigns a new random `clientId` on each `new Y.Doc()` — if PeerManager creates a fresh `AIPeer` for the same room, it is a completely new client from Y.js's perspective.

**Consequences:**
Ghost AI presence avatars confuse human collaborators. Uncaught exceptions from in-flight stream writes to destroyed docs accumulate in server logs. Memory leak if doc references are not released.

**Prevention:**
- In `AIPeer.destroy()`, always call `this.provider.awareness.setLocalState(null)` BEFORE `this.provider.destroy()`.
- Before calling `provider.destroy()`, cancel any in-flight stream via `AbortController.abort()` and await the generator's `return()`.
- In `PeerManager`, track a `destroying: boolean` flag per room. AI service layer must check this flag before writing to the Y.Doc.
- Keep the same `AIPeer` instance alive for the room as long as at least one human is connected; do not recreate it on reconnect.

**Phase:** AIPeer + PeerManager implementation. The destroy sequence must be fully correct before PeerManager's lifecycle logic is built on top of it.

---

### Pitfall 3: Claude Streaming — Errors After 200 OK Are Not Thrown, They Are SSE Events

**What goes wrong:**
The Anthropic API returns HTTP 200 for all streaming requests that begin successfully. If an `overloaded_error` (529) or `api_error` (500) occurs mid-stream — after the first token has been sent — it arrives as an error event in the SSE stream body, not as a non-200 HTTP status. Code that only handles the initial HTTP response status will miss these errors and instead terminate the stream silently, leaving `Y.Map("ai-suggestions")` with a partial suggestion entry whose `status` never transitions from `'pending'` to `'done'` or `'error'`.

From official docs: "When receiving a streaming response via SSE, it's possible that an error can occur after returning a 200 response, in which case error handling wouldn't follow these standard mechanisms."

The `@anthropic-ai/sdk` TypeScript SDK surfaces these as thrown exceptions from the `for await (const event of stream)` loop — but ONLY if the loop body or the generator propagate them correctly. Swallowing errors with an empty `catch` block in the streaming consumer means the Ollama fallback is never triggered.

**Why it happens:**
Developers model streaming error handling after REST error handling (check status code, throw if not 2xx). SSE streams carry both data and error events inline. The SDK wraps mid-stream errors as thrown exceptions from the async iterator, which is non-obvious.

**Consequences:**
- Suggestions stuck in `'pending'` state with no content, no error message, no user feedback.
- Ollama fallback never triggered despite Claude being unavailable.
- At Tier 1 (50 RPM for Claude Sonnet 4.x), a single active project with multiple AI requests can hit rate limits quickly — if 529 errors are swallowed, the system silently degrades.

**Prevention:**
```typescript
// In the Claude streaming provider:
try {
  const stream = anthropic.messages.stream({ ... })
  for await (const event of stream) {
    if (event.type === 'content_block_delta') {
      yield event.delta.text  // forward to caller
    }
  }
  // Check for stream-level errors AFTER the loop
  const finalMsg = await stream.finalMessage()
  // (SDK throws if stream ended with error)
} catch (err) {
  if (err instanceof Anthropic.APIError && err.status === 429) {
    // Respect retry-after header before fallback
    const retryAfter = err.headers?.['retry-after'] ?? '5'
    await sleep(parseInt(retryAfter, 10) * 1000)
  }
  throw err  // propagate to the fallback layer
}
```

- Always propagate errors from the Claude provider up to the fallback orchestrator — never catch-and-swallow.
- On `429` or `529`, read the `retry-after` header (always present on Anthropic rate limit responses) before triggering the Ollama fallback.
- Write a partial suggestion entry to `Y.Map` with `status: 'error'` and an `errorMessage` field when streaming fails. Never leave entries in `'pending'` permanently.

**Phase:** Claude streaming provider implementation. Error propagation must be correct before the fallback chain is wired.

---

### Pitfall 4: Ollama NDJSON Streaming — Chunk Boundaries Split JSON Lines

**What goes wrong:**
Ollama's `/api/generate` and `/api/chat` endpoints return newline-delimited JSON (NDJSON). When consumed with Node.js `fetch` and `response.body` as an async iterator, TCP/network layer chunking means a single `chunk.toString()` may contain:
- A complete JSON line plus the start of the next: `{"response":"He"}\n{"respon`
- Multiple complete lines: `{"response":"llo"}\n{"response":" W"}\n`
- A partial line with no newline yet: `{"response":"or`

Code that does `JSON.parse(chunk.toString())` on each raw chunk will throw `SyntaxError: Unexpected end of JSON` on every split boundary. This is confirmed as the cause of Ollama integration failures in multiple downstream tools (oh-my-opencode#1120, oh-my-opencode#1124).

Additionally, Ollama returns an ECONNREFUSED when Ollama is not running. If this error is not caught and surfaced as `AIProviderStatus = 'unavailable'` on startup, the server crashes instead of degrading gracefully.

**Why it happens:**
Developers familiar with JSON APIs assume each received chunk is a complete, parseable unit. NDJSON requires a line-accumulation buffer that splits on `\n` and parses each complete line independently.

**Consequences:**
- Ollama fallback crashes the AI service on every streaming request.
- If Ollama is not running and ECONNREFUSED is unhandled, it propagates to Express and crashes the entire server process.

**Prevention:**
```typescript
async function* streamOllama(url: string, body: object): AsyncGenerator<string> {
  const response = await fetch(`${url}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),  // hard timeout
  })
  if (!response.ok) throw new Error(`Ollama HTTP ${response.status}`)

  let buffer = ''
  const decoder = new TextDecoder()
  for await (const rawChunk of response.body as AsyncIterable<Uint8Array>) {
    buffer += decoder.decode(rawChunk, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''  // last element may be incomplete
    for (const line of lines) {
      if (!line.trim()) continue
      const parsed = JSON.parse(line)  // safe: complete line
      if (parsed.response) yield parsed.response
      if (parsed.done) return
    }
  }
}
```

- On server startup, probe the Ollama URL with a HEAD or lightweight `/api/tags` request and set `AIProviderStatus` to `'unavailable'` if ECONNREFUSED. Never throw this to the process — catch it and log.
- Wrap all Ollama fetch calls in `try/catch`. If ECONNREFUSED, return `status: 'unavailable'`, not an exception.
- Test the line-accumulation buffer with a unit test that feeds split-boundary chunks to the parser.

**Phase:** Ollama streaming provider implementation. The line-accumulation buffer must be the very first thing written, not an afterthought after debugging production failures.

---

### Pitfall 5: Y.Text Apply — Line-to-Offset Calculation Races the Document

**What goes wrong:**
`AISuggestion` stores `lineStart` and `lineEnd` (from `yjs-schema.ts`). Applying an accepted suggestion to `Y.Text` requires converting these line numbers to character offsets. The current `yjs-utils.ts` only exposes `getCurrentFileContent()` which returns a plain string. Developers compute the offset as:

```typescript
const content = ytext.toString()
const offset = content.split('\n').slice(0, lineStart).join('\n').length + lineStart
ytext.delete(offset, length)
ytext.insert(offset, newCode)
```

**The race:** Between the moment the AI generated `lineStart`/`lineEnd` (when it read the document) and the moment `accept` is processed, human collaborators may have inserted or deleted lines above `lineStart`. The character offset computed from the *current* document content is correct for the current state, but `lineStart` is now pointing at a different semantic line than the AI intended.

Y.js CRDTs resolve concurrent ops on the character level — they do not remap line numbers. A suggestion accepted 10 seconds after it was generated may apply to the wrong lines if other edits happened in that interval.

**A second bug:** Doing `ytext.delete()` + `ytext.insert()` as two separate operations outside a `Y.doc.transact()` fires two observer events on all connected clients. Human collaborators see an intermediate deleted state flash in their Monaco editor before the insert arrives. This is not a correctness issue but causes editor flicker and may trigger Monaco's undo stack incorrectly.

**Why it happens:**
Line numbers are a human-readable abstraction over character offsets. CRDTs operate on character-level positions. Line numbers are only meaningful at the instant they are computed.

**Consequences:**
- Accepted suggestions silently corrupt code at the wrong line in live documents.
- Editor flickers with a blank line when accept is clicked, even when positions are correct.

**Prevention:**
- Always wrap Y.Text mutations in `doc.transact()`:
  ```typescript
  doc.transact(() => {
    ytext.delete(offset, deleteLength)
    ytext.insert(offset, suggestion.code)
  }, 'ai-peer')  // origin tag prevents observer re-entry
  ```
- On the accept flow, re-read `ytext.toString()` at the moment of apply (not from the suggestion's original context). Compute the offset fresh from the current document state.
- Store `contextHash` (a short hash of the target region at suggestion-creation time) in `AISuggestion`. On accept, verify the current document content at those lines matches the hash. If not, show a "document changed, review before applying" warning rather than blindly applying.
- Add `explanation` and `author` fields to `AISuggestion` as planned in PROJECT.md — the `author` field lets the frontend show when a suggestion was generated relative to current doc state.

**Phase:** Accept/apply flow implementation. The transact wrapper must be mandatory from the first commit. The `contextHash` validation can be a later enhancement but must be in the roadmap.

---

### Pitfall 6: `ai:status` Socket.io Broadcast — Event Scoped to Socket Not Room

**What goes wrong:**
The `ai:status` event in `socket-events.ts` has this signature:
```typescript
'ai:status': (status: 'thinking' | 'streaming' | 'done' | 'error') => void
```

It carries no `projectId`. When Express receives an `ai:suggest` event, the typical mistake is:

```typescript
socket.emit('ai:status', 'thinking')  // WRONG: emits only to the requesting socket
```

Instead of:

```typescript
io.to(`project:${projectId}`).emit('ai:status', 'thinking')  // CORRECT: all room members
```

All human collaborators in the same project room should see the AI status indicator change (not just the user who triggered the suggestion). Without the room broadcast, the AI panel on collaborators B and C shows no activity while A sees the full thinking/streaming/done sequence.

A second mistake: emitting `ai:status` events from a room that the AI-triggering socket has not yet joined. The `ai:suggest` handler runs before `socket.join(room)` in some implementations, meaning `io.to(room).emit()` reaches zero sockets.

**Why it happens:**
The `sandbox:status` event (already implemented) correctly scopes by projectId via the room. New developers implementing `ai:suggest` copy the pattern but miss that `sandbox:run` explicitly calls `socket.join(room)` before emitting — a step that `ai:suggest` may omit.

**Consequences:**
- AI status indicator only updates for the user who clicked "suggest."
- Other collaborators have no idea the AI is working, causing duplicate requests.

**Prevention:**
- `ai:suggest` handler must call `socket.join(`project:${projectId}`)` before any `io.to(room).emit()`.
- Emit all `ai:status` events via `io.to(`project:${projectId}`)` — never via `socket.emit`.
- Add a `projectId` field to `ai:status` in `socket-events.ts` for future-proofing, matching the existing `sandbox:status` signature: `'ai:status': (projectId: string, status: ...) => void`.
- Unit test: two sockets in the same room, one triggers `ai:suggest` — both must receive all `ai:status` events.

**Phase:** Express AI socket handler implementation. Get the room scoping right in the first commit — retroactively fixing it requires frontend changes too (subscription must match the emission scope).

---

### Pitfall 7: SSE From Express — Response Buffering Swallows All Tokens Until Stream Ends

**What goes wrong:**
Express 5 (currently in use per `package.json`) uses `res.write()` for streaming, but two layers silently buffer the output:

1. **Express compression middleware**: If `compression()` is added to the Express app (a common performance add-on), it buffers the response body until the stream ends to compute the Content-Encoding. All SSE tokens arrive at the client simultaneously when streaming finishes, defeating the purpose of streaming.

2. **Nginx/proxy buffering in production**: The `proxy_buffering on` default in Nginx accumulates the full SSE stream body before forwarding. Even correctly flushing Express does not help.

In development (direct Express access), neither proxy buffering nor compression apply, so SSE appears to work. The issue only manifests in production or behind a reverse proxy.

**Additionally**, the SSE `Content-Type` must be `text/event-stream` and `Cache-Control: no-cache` must be set before the first `res.write()`. If headers are sent after writing begins (e.g., in a middleware), Node.js throws `Cannot set headers after they are sent to the client`.

**Why it happens:**
Developers test SSE locally and see correct streaming behavior. The compression middleware is added later as a performance optimization. Buffering only manifests under the production topology.

**Consequences:**
- SSE chat streaming appears broken in production: tokens appear all at once after a long delay.
- Hard to debug: local dev always works, production always fails.

**Prevention:**
```typescript
// In the SSE route handler — set ALL headers before first write:
res.setHeader('Content-Type', 'text/event-stream')
res.setHeader('Cache-Control', 'no-cache')
res.setHeader('Connection', 'keep-alive')
res.setHeader('X-Accel-Buffering', 'no')  // disables Nginx proxy_buffering for this response
res.flushHeaders()  // send headers immediately

// If compression middleware is installed:
// @ts-ignore — res.flush() is added by compression middleware
if (typeof res.flush === 'function') res.flush()
```

- Do NOT apply Express `compression()` to SSE routes. Use a path exclusion: `app.use(compression({ filter: (req) => req.path !== '/api/ai/stream' }))`.
- Set `proxy_buffering off; proxy_cache off;` in the Nginx location block for the `/api/ai/` path in the production Nginx config.
- Test in staging with the same Nginx config as production before declaring SSE "working."

**Phase:** Express AI streaming routes. The `X-Accel-Buffering: no` header and `flushHeaders()` call must be in the initial SSE implementation — not added after a production debugging session.

---

### Pitfall 8: Zustand Chat Store — localStorage Persist Causes Next.js 15 Hydration Mismatch

**What goes wrong:**
Zustand's `persist` middleware, when configured with `storage: createJSONStorage(() => localStorage)`, causes a hydration mismatch in Next.js 15 App Router. The sequence:

1. Server renders `ChatSidebar` with an empty messages array (server has no localStorage).
2. Client hydrates from localStorage — messages array is non-empty (from previous session).
3. React detects HTML mismatch, throws hydration error, and the entire component subtree re-mounts from scratch.

This produces a flash of empty content followed by the persisted messages appearing, AND a React hydration error in the console: `Error: Hydration failed because the server rendered HTML didn't match the client.`

The risk is higher for this project because `ChatSidebar` is described as ephemeral — chat messages are session-specific and should NOT persist across page reloads. But if a developer accidentally applies `persist` to the chat store (copying a pattern from a persistent store), this bug is introduced silently.

**Why it happens:**
App Router runs Server Components by default. Any Zustand store with `persist` that touches `localStorage` initializes differently on server vs. client. Confirmed in zustand#1377 and zustand#1382.

**Consequences:**
- Hydration error in production React logs.
- Chat messages from a previous session appear briefly then disappear, or vice versa.
- If the hydration error is severe, the entire React tree fails to mount.

**Prevention:**
- The chat Zustand store must NOT use `persist` middleware at all. Chat messages are session-ephemeral — they should clear on page reload. This is an explicit design requirement, not a workaround.
- If any store legitimately needs persistence (e.g., model preference), use `skipHydration: true` in the persist options and call `useStore.persist.rehydrate()` inside a `useEffect`:
  ```typescript
  useEffect(() => {
    useAIStore.persist.rehydrate()
  }, [])
  ```
- For the ChatSidebar specifically: store messages in module-level state (outside React) keyed by `projectId`, or simply let them clear on navigation — this is acceptable for ephemeral chat.
- Run `next build && next start` and open the browser console. Any hydration warning involving the chat store indicates incorrect persistence.

**Phase:** ChatSidebar + Zustand store implementation. The no-persist decision for the chat store must be documented explicitly in the phase spec to prevent future developers from "improving" it by adding persistence.

---

### Pitfall 9: AIPeer Awareness — `isAI: true` Field Missing from Standard Awareness Schema

**What goes wrong:**
The AI peer connects to Hocuspocus and sets awareness state to mark itself as the AI collaborator:
```typescript
provider.awareness.setLocalStateField('user', {
  name: AI_PEER.NAME,      // 'iTECify AI'
  color: AI_PEER.COLOR,    // '#8b5cf6'
  isAI: true,
})
```

The frontend's presence bar reads awareness states and renders avatars. If the `isAI` field is not documented in a shared type, different frontend components will handle it differently: the presence bar may render the AI as a human user (showing the wrong avatar), the editor cursor may render an AI cursor using the same Y.js per-clientId CSS as human cursors, and there is no way to distinguish the AI peer from the list.

Additionally, the awareness state for the server-side peer is set BEFORE the provider's WebSocket is confirmed connected. If `setLocalStateField` is called on a disconnected provider, the state is held locally but never broadcast to peers. The broadcast happens on reconnect — but if reconnect takes time, there is a window where the AI is actively writing to `Y.Map` but its awareness state is invisible to humans.

**Why it happens:**
Awareness state schema is not enforced by TypeScript — it is a plain `Record<string, any>`. Without a shared type definition, each consumer interprets the fields differently. Calling `setLocalStateField` before `onConnect` fires is a timing issue from assuming the provider is immediately connected.

**Prevention:**
- Define an `AwarenessState` interface in `packages/shared/src/yjs-schema.ts`:
  ```typescript
  export interface AwarenessState {
    user: {
      name: string
      color: string
      isAI?: boolean
    }
  }
  ```
- Set awareness state inside the `HocuspocusProvider` `onConnect` callback, not in the constructor:
  ```typescript
  provider.on('connect', () => {
    provider.awareness.setLocalStateField('user', { name: AI_PEER.NAME, color: AI_PEER.COLOR, isAI: true })
  })
  ```
- In the frontend presence bar, filter out `isAI: true` states from the human user count and render the AI with a dedicated robot icon rather than an avatar.

**Phase:** AIPeer awareness implementation AND frontend SuggestionPanel/ChatSidebar. Both sides must handle `isAI` consistently — the type definition must come first.

---

## Moderate Pitfalls

### Pitfall 10: Claude API — Mid-Stream Interruption Leaves Y.Doc in Inconsistent State

**What goes wrong:**
If the user navigates away (frontend disconnects from Socket.io) while a Claude stream is in progress, the stream continues server-side. The `ai:status` broadcast goes to an empty room (zero sockets). `Y.Map("ai-suggestions")` still receives the final `.set()` call. The suggestion is written but never surfaced to any client. On reconnect, the client observes a completed `'pending'`-status suggestion with no way to know it was completed.

**Prevention:**
- `PeerManager` must track in-flight streams per room. On room empty (all sockets left `project:${projectId}`), call `abortController.abort()` to cancel the stream.
- The suggestion entry in `Y.Map` must be updated to `status: 'error'` with `errorMessage: 'Cancelled — no clients in room'` on abort, never left in `'pending'`.
- Alternatively, only write the final suggestion to `Y.Map` when the stream completes successfully (accumulate in memory during streaming, commit atomically at end).

**Phase:** PeerManager lifecycle + streaming flow. Define the abort path before implementing streaming — it is harder to retrofit.

---

### Pitfall 11: Y.Map Concurrent Writes — Two AIPeer Instances for Same Room

**What goes wrong:**
If `PeerManager` is not strictly singleton-per-room (e.g., two rapid `ai:suggest` events arrive before the first `AIPeer.connect()` resolves), two `AIPeer` instances may be created for the same Hocuspocus room. Both connect, both write to `Y.Map("ai-suggestions")` with different `clientId` values. This does not corrupt Y.js (Y.Map is LWW), but it means:
- Double AI presence avatars in the presence bar.
- Two simultaneous streaming requests to Claude for the same prompt (doubles API cost).
- Race condition in which suggestion lands in Y.Map depends on network timing.

**Prevention:**
- `PeerManager.getOrCreate(projectId)` must use a `Map<string, Promise<AIPeer>>` — not `Map<string, AIPeer>`. Store the creation promise, not the completed instance. Concurrent calls to `getOrCreate` for the same room await the same promise.
- Add a `connecting` state to `AIPeer` and check it before starting a new connection.

**Phase:** PeerManager implementation. The promise-keyed map pattern must be in the initial design.

---

### Pitfall 12: `@anthropic-ai/sdk` AbortController Listener Leak on Long-Running Server

**What goes wrong:**
In the Anthropic TypeScript SDK, each streaming request adds abort event listeners to a shared `AbortSignal`. In a long-running Express server handling many AI requests, if the streams are not properly torn down (e.g., stream consumer exits early without calling `stream.controller.abort()` or consuming the full stream), MaxListenersExceededWarning fires and Node.js eventually logs memory pressure. This is tracked in anthropics/claude-code#2629 and nodejs/node#55328.

**Prevention:**
- Always use `try/finally` to abort the stream on early exit:
  ```typescript
  const stream = anthropic.messages.stream({ ... })
  try {
    for await (const event of stream) { ... }
  } finally {
    stream.controller.abort()  // no-op if stream finished normally
  }
  ```
- Set `process.setMaxListeners(50)` on server startup to suppress false warnings if multiple concurrent streams are expected (default is 10 listeners).
- Monitor `process.memoryUsage().heapUsed` in the `/api/health` endpoint to detect long-term leaks.

**Phase:** Claude streaming provider. The `try/finally` abort pattern must be in every streaming code path from the start.

---

### Pitfall 13: Ollama Model Not Found — `404` Treated as Transient Error

**What goes wrong:**
Ollama returns HTTP 404 with body `{"error":"model 'codellama' not found, try pulling it first"}` when the requested model has not been pulled. If the AI service layer treats all non-200 Ollama responses as transient errors (and retries), it will retry the 404 forever, looping until a timeout. This burns server resources and delays the error report to the user.

**Prevention:**
- Distinguish Ollama error types:
  - `404`: Model not found — permanent until `ollama pull` is run. Set `AIProviderStatus: 'unavailable'` and do not retry.
  - `503` / ECONNREFUSED: Ollama not running — permanent for this session. Set `'unavailable'`, do not retry.
  - `500`: May be transient. Retry once with backoff, then set `'unavailable'`.
- On server startup, probe `/api/tags` and log available models. If the configured model is not in the list, log a warning: `[ai-peer] Ollama model 'codellama' not found. Run: ollama pull codellama`.
- Surface model availability in the ModelSelector frontend component via a `/api/ai/providers` endpoint.

**Phase:** Ollama provider implementation + ModelSelector UI.

---

## Minor Pitfalls

### Pitfall 14: `AISuggestion.model` Field — Stale Values in Existing Y.Doc

**What goes wrong:**
`ai-types.ts` currently defines `AIModel` as `'claude-3-5-sonnet' | 'claude-3-haiku' | 'ollama-local'`. PROJECT.md notes that `claude-sonnet-4-20250514` must be added. Any existing Hocuspocus SQLite databases (from dev sessions) that have `Y.Map("ai-suggestions")` entries with old model values will cause TypeScript type assertion failures if the frontend's model display logic uses exhaustive switch statements.

**Prevention:**
- When extending `AIModel`, add a `string` catch-all branch to all switch statements that handle model values.
- Treat `AISuggestion.model` as a display string, not a discriminated union, in the frontend.
- Include a DB migration note in the phase spec: clear the SQLite `documents` table when the schema changes.

**Phase:** Contract extension phase (before any implementation).

---

### Pitfall 15: Express 5 `async` Route Handler — Unhandled Promise Rejection Crashes Server

**What goes wrong:**
Express 4 does not catch unhandled rejections from `async` route handlers. Express 5 (in use here) adds auto-wrapping of async routes, but only for the main request handler — not for nested `io.on('connection', async ...)` callbacks in Socket.io. An unhandled rejection inside `socket.on('ai:suggest', async ...)` will crash the Express process in Node.js 22 (which has `--experimental-default-unhandled-rejections=throw` behavior).

**Prevention:**
- Wrap all `socket.on` async handlers with an explicit try/catch that emits an error event rather than rejecting:
  ```typescript
  socket.on('ai:suggest', async (projectId, context) => {
    try {
      await handleAISuggest(projectId, context, socket, io)
    } catch (err) {
      console.error('[ai-socket] Unhandled error:', err)
      socket.emit('ai:status', 'error')
    }
  })
  ```
- Add a global `process.on('unhandledRejection', ...)` handler that logs and emits metrics without crashing the process.

**Phase:** Express AI socket handler. This pattern is already used correctly in `sandbox-socket.ts` — follow the same pattern.

---

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| `HocuspocusProviderWebsocket` + Node.js | `url` on `HocuspocusProvider` when `websocketProvider` is set | `url` must be on `HocuspocusProviderWebsocket`; provider's `url` is silently ignored |
| AIPeer destroy | `provider.destroy()` without clearing awareness | Call `awareness.setLocalState(null)` first, abort in-flight streams second, then `provider.destroy()` |
| Claude SSE mid-stream error | Check HTTP status only | Handle error events from `for await` loop body; mid-stream errors arrive as thrown exceptions from the SDK iterator |
| Ollama NDJSON chunks | `JSON.parse(chunk.toString())` | Maintain a line-accumulation buffer; split on `\n`, parse only complete lines |
| Y.Text accept/apply | `ytext.delete()` then `ytext.insert()` outside transact | Always wrap in `doc.transact(() => { ... }, 'ai-peer')` to prevent observer double-fire |
| `ai:status` broadcast | `socket.emit('ai:status', ...)` | `io.to('project:' + projectId).emit('ai:status', ...)` after explicit `socket.join(room)` |
| Zustand chat store | Adding `persist` middleware | Chat messages are ephemeral — no `persist`. Use `skipHydration` + `useEffect` rehydration for any store that does persist |
| AIPeer awareness timing | `setLocalStateField` in constructor | Call it inside the `provider.on('connect')` callback |
| Ollama 404 | Retry on all non-200 | 404 = model not found (permanent); 5xx = transient; ECONNREFUSED = Ollama not running |

---

## Phase-Specific Warnings

| Phase Topic | Likely Pitfall | Mitigation |
|-------------|---------------|------------|
| AIPeer class skeleton | Wrong `url` target — silent mismatch | Log resolved connection URL on `onConnect`; assert room name matches |
| PeerManager implementation | Race condition creating two peers for same room | Use `Map<string, Promise<AIPeer>>` not `Map<string, AIPeer>` |
| AIPeer destroy flow | Awareness ghost + in-flight stream write to destroyed doc | `setLocalState(null)` → `abortController.abort()` → `provider.destroy()`, in that order |
| Claude streaming provider | Mid-stream errors silently swallowed | Error must propagate to fallback layer; never catch-and-swallow in the streaming consumer |
| Claude streaming provider | AbortController listener leak | `try/finally` with `stream.controller.abort()` on every code path |
| Ollama streaming provider | Chunk boundary JSON parse failure | Line-accumulation buffer is not optional; must be the first implementation detail |
| Ollama availability check | ECONNREFUSED crashes server | Probe on startup; set `AIProviderStatus: 'unavailable'`; never throw to process |
| Y.Text accept flow | Wrong line-to-offset on live document | Re-read `ytext.toString()` at accept time; always transact |
| Express AI socket handler | `socket.emit` instead of `io.to(room).emit` | All `ai:status` events must be room-scoped |
| SSE streaming route | Response buffered until stream ends | `flushHeaders()` + `X-Accel-Buffering: no` in initial implementation |
| Zustand chat store | Accidental `persist` adds hydration error | Document "no persist" as a hard requirement in the ChatSidebar phase spec |
| AIPeer awareness schema | `isAI` field handled inconsistently | Define `AwarenessState` in `yjs-schema.ts` before implementing either AIPeer or SuggestionPanel |
| Contract extension | Old model values in SQLite crash frontend | Add catch-all to model switch statements; note SQLite clear in migration |

---

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Wrong URL on `HocuspocusProviderWebsocket` | LOW | Move `url` from provider to socket constructor; redeploy |
| Ghost AI presence avatars | LOW | Fix `setLocalState(null)` before destroy; existing ghosts clear in 30s |
| Suggestions stuck in `'pending'` | MEDIUM | Add mid-stream error handler + `status: 'error'` write; clear affected suggestions from SQLite |
| Ollama chunk parse crash | LOW | Add line-accumulation buffer; no data migration needed |
| Wrong Y.Text apply offset | HIGH (data integrity) | Requires per-file audit of applied suggestions; add `contextHash` validation going forward |
| SSE buffered in production | LOW-MEDIUM | Add `X-Accel-Buffering: no` header + Nginx config change; no code rewrite needed |
| Zustand hydration error | LOW | Remove `persist` from chat store; clear localStorage in affected browsers |
| Two AIPeer instances for same room | MEDIUM | Add promise-keyed map to PeerManager; existing duplicate suggestions in Y.Map must be deduplicated |

---

## Sources

- [Hocuspocus issue #582 — Document new WebsocketProvider usage vs WebsocketPolyfill](https://github.com/ueberdosis/hocuspocus/issues/582)
- [Anthropic API Errors — mid-stream error behavior](https://platform.claude.com/docs/en/api/errors)
- [Anthropic Rate Limits — retry-after header, tier limits](https://platform.claude.com/docs/en/api/rate-limits)
- [Ollama NDJSON streaming — integration failure (oh-my-opencode#1120)](https://github.com/code-yeongyu/oh-my-opencode/issues/1120)
- [Ollama NDJSON streaming — integration failure (oh-my-opencode#1124)](https://github.com/code-yeongyu/oh-my-opencode/issues/1124)
- [Ollama ECONNREFUSED issue tracker](https://github.com/ollama/ollama/issues/2513)
- [Yjs Awareness Documentation — 30-second timeout, state cleanup](https://docs.yjs.dev/api/about-awareness)
- [Yjs — clientID conflict warning (two docs same ID)](https://docs.yjs.dev/api/faq)
- [Yjs community — Y.Text replace and concurrent delete/insert pitfalls](https://discuss.yjs.dev/t/is-it-possible-to-force-a-y-text-deletion-and-or-have-a-special-replace-method/2690)
- [Zustand persist + Next.js hydration error (issue #1377)](https://github.com/pmndrs/zustand/issues/1377)
- [Zustand persist + SSR discussion (#1382)](https://github.com/pmndrs/zustand/discussions/1382)
- [Anthropic SDK AbortController listener leak (claude-code#2629)](https://github.com/anthropics/claude-code/issues/2629)
- [Node.js AbortController memory leak (nodejs/node#55328)](https://github.com/nodejs/node/issues/55328)
- [SSE buffering behind Nginx — X-Accel-Buffering header](https://oneuptime.com/blog/post/2025-12-16-server-sent-events-nginx/view)
- [Socket.io Rooms — join/leave and broadcast patterns](https://socket.io/docs/v3/rooms/)

---

*Pitfalls research for: iTECify v1.2 — AI Peer Integration*
*Researched: 2026-03-29*
