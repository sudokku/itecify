# Technology Stack

**Project:** iTECify v1.2 — AI Peer Integration
**Researched:** 2026-03-29
**Confidence:** HIGH (all versions verified against live npm registry and official docs)

---

## Scope of This Document

This file covers ONLY the NEW packages required for milestone v1.2. It does not re-document the
validated baseline stack from v1.1 (Next.js 16, Hocuspocus, Monaco, y-monaco, @hocuspocus/provider,
xterm, NextAuth, Prisma, Docker, Socket.io). Those are already installed and working.

**Existing baseline already installed (do not reinstall):**

| Workspace | Already-installed packages relevant to AI work |
|-----------|-----------------------------------------------|
| `apps/server` | `socket.io@^4.8.3`, `express@^5.2.1`, `@hocuspocus/server@^3.4.4`, `yjs` (hoisted), `y-protocols@^1.0.7` |
| `apps/web` | `yjs@^13.6.30`, `@hocuspocus/provider@^3.4.4`, `y-protocols@^1.0.7`, `socket.io-client@^4.8.3` |
| `packages/ai-peer` | `@itecify/shared@*` only — empty shell, all AI deps go here |

**Key constraint from v1.1 research (still applies):** `yjs` must remain a singleton enforced by
root `overrides.yjs`. The AI peer adds a second in-process Y.js client; any version mismatch will
cause silent CRDT desync between the human editor and AI suggestions map.

---

## Model ID Correction

PROJECT.md references `claude-sonnet-4-20250514`. That model now appears in the **Legacy models**
section of the Anthropic docs (still usable, not deprecated). The **current recommended** model
is `claude-sonnet-4-6` (no snapshot suffix — it is the alias). Both IDs work; the AI service
layer should default to `claude-sonnet-4-6` and accept the legacy ID as a fallback for callers
that still pass the old string.

**Implication for `ai-types.ts`:** The `AIModel` type must be extended to include
`claude-sonnet-4-6` (and optionally `claude-sonnet-4-20250514` as a legacy alias).

---

## New Packages Required for v1.2

### 1. Claude API Streaming — `packages/ai-peer` and `apps/server`

| Package | Version | Purpose | Why |
|---------|---------|---------|-----|
| `@anthropic-ai/sdk` | `^0.80.0` | Anthropic Claude HTTP client with streaming | Official Anthropic SDK; ships its own TypeScript declarations; no `@types/` package needed. `messages.stream()` returns a `MessageStream` helper with event-based API (`.on('text', ...)`) and `await stream.finalMessage()`. |

**Installation target:** `packages/ai-peer` (the AI service layer lives here; `apps/server` imports
`@itecify/ai-peer` as a workspace dep, so the SDK is transitively available).

**Streaming API surface (verified from helpers.md, HIGH confidence):**

```typescript
import Anthropic from '@anthropic-ai/sdk'

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

// Event-driven stream — recommended for AI peer suggestion generation
const stream = client.messages.stream({
  model: 'claude-sonnet-4-6',
  max_tokens: 1024,
  messages: [{ role: 'user', content: prompt }],
})

// Delta-by-delta text — pipe into SSE or collect
stream.on('text', (delta: string, snapshot: string) => { /* ... */ })

// Await the complete message when done
const message = await stream.finalMessage()

// Abort mid-stream (e.g., on client disconnect)
stream.abort()
```

Alternatively, use the `AsyncIterable` path (lower memory overhead, no event listener boilerplate):

```typescript
const stream = await client.messages.create({
  model: 'claude-sonnet-4-6',
  max_tokens: 1024,
  stream: true,
  messages: [{ role: 'user', content: prompt }],
})
for await (const chunk of stream) {
  if (chunk.type === 'content_block_delta') { /* chunk.delta.text */ }
}
```

Use `messages.stream()` when you need `finalMessage()` or abort support. Use `create({ stream: true })`
when you are forwarding raw chunks to SSE without accumulation.

---

### 2. Server-Side Y.js Peer (ws polyfill) — `packages/ai-peer`

| Package | Version | Purpose | Why |
|---------|---------|---------|-----|
| `y-websocket` | `^3.0.0` | WebsocketProvider client for Node.js AI peer | The AI peer must connect to Hocuspocus (port 3001) as a Y.js client, write into `ai-suggestions` Y.Map, and set awareness state. `@hocuspocus/provider` (already in apps/web) is a browser-only package. `y-websocket@3.0.0` WebsocketProvider + ws polyfill is the correct server-side client. |
| `ws` | `^8.18.0` | WebSocket client/server for Node.js | ws polyfill required because `WebsocketProvider` expects a browser `WebSocket` global; in Node.js you pass `{ WebSocketPolyfill: ws }`. ws@8.x is the current major with Node 22 support. |
| `@types/ws` | `^8.18.1` | TypeScript declarations for ws | ws does not ship its own declarations; `@types/ws@8.18.1` matches the ws@8.x API surface. |

**IMPORTANT — y-websocket v3 breaking change:** v3.0.0 removed the bundled server (now in a
separate `y-websocket-server` repo). The **client** (`WebsocketProvider`) is unchanged. The AI peer
only needs the client to connect to the existing Hocuspocus server on port 3001. No server-side
y-websocket scaffolding is needed.

**Do NOT use `@hocuspocus/provider` for the server-side peer.** That package is designed for
browser environments and imports browser globals. Use `y-websocket` with the `ws` polyfill.

**Server-side WebsocketProvider pattern (HIGH confidence, verified from y-websocket README):**

```typescript
import * as Y from 'yjs'
import { WebsocketProvider } from 'y-websocket'
import WebSocket from 'ws'
import { Awareness } from 'y-protocols/awareness'
import { AI_PEER, YDOC_KEYS } from '@itecify/shared'

const doc = new Y.Doc()

const provider = new WebsocketProvider(
  'ws://localhost:3001',
  roomName,        // project ID — matches the Hocuspocus document name
  doc,
  {
    WebSocketPolyfill: WebSocket,
    // Hocuspocus expects a token query param for auth
    params: { token: internalServiceToken },
  }
)

// Set AI peer awareness state (shows up as a colored participant)
provider.awareness.setLocalState({
  user: {
    name: AI_PEER.NAME,     // 'iTECify AI'
    color: AI_PEER.COLOR,   // '#8b5cf6'
    isAI: true,
  },
})

// Write a suggestion into the shared Y.Map
const suggestions = doc.getMap<AISuggestion>(YDOC_KEYS.AI_SUGGESTIONS)
suggestions.set(suggestionId, { id: suggestionId, code, model, ... })
```

`y-protocols` is already installed in `apps/server` (peer dep of `@hocuspocus/server`). It does
NOT need to be reinstalled in `packages/ai-peer` — npm workspace hoisting will resolve it from
`node_modules/y-protocols`. However, explicitly listing it as a peer dep in `packages/ai-peer`'s
`package.json` is recommended for clarity.

---

### 3. Ollama NDJSON Streaming Client — `packages/ai-peer`

| Package | Version | Purpose | Why |
|---------|---------|---------|-----|
| `ollama` | `^0.6.3` | Official Ollama JavaScript client with streaming | Ships TypeScript types; `generate()` and `chat()` both support `stream: true` → `AsyncGenerator`; handles the NDJSON chunked response parsing internally; no need to write raw `fetch` + NDJSON parser. |

**Streaming pattern (HIGH confidence, verified from ollama-js README):**

```typescript
import { Ollama } from 'ollama'

const ollama = new Ollama({ host: process.env.OLLAMA_HOST ?? 'http://localhost:11434' })

// AsyncGenerator — yields one chunk per NDJSON line
const stream = await ollama.generate({
  model: 'codellama',
  prompt: userPrompt,
  stream: true,
})

for await (const chunk of stream) {
  process.stdout.write(chunk.response)
  if (chunk.done) break
}
```

**Why not raw fetch + NDJSON?** The manual approach requires splitting `response.body` by newlines,
JSON-parsing each line, and handling partial buffer flushes. `ollama` does this correctly; no point
reimplementing it. `ollama-node`, `@langchain/ollama`, and `ai-sdk-ollama` are alternative wrappers
but add unnecessary abstraction layers for this use case.

---

### 4. SSE from Express — `apps/server` (no new packages)

No new packages are needed. SSE is implemented with Express's built-in `res.write()` and
`res.flushHeaders()`. The project already uses `express@^5.2.1`.

**SSE pattern (no new deps, HIGH confidence):**

```typescript
// POST /api/ai/stream — client opens an EventSource to this route
app.get('/api/ai/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')
  res.flushHeaders()    // send headers before first write

  // Feed Claude stream into SSE
  const stream = client.messages.stream({ ... })
  stream.on('text', (delta) => {
    res.write(`data: ${JSON.stringify({ delta })}\n\n`)
  })
  stream.on('end', () => {
    res.write('data: [DONE]\n\n')
    res.end()
  })

  // Cleanup on client disconnect
  req.on('close', () => stream.abort())
})
```

**Note on `res.flush()` vs `res.flushHeaders()`:** `res.flush()` is deprecated in Node.js core
(OutgoingMessage.flush deprecation). `res.flushHeaders()` sends buffered headers. If the server uses
`compression` middleware, call `res.flush()` after each `res.write()` call to push compressed chunks
immediately — but this project does not use `compression`, so `res.flush()` is not needed.

**Socket.io alternative:** The project already has Socket.io on port 3002. For chat streaming,
emitting `ai:token` events via Socket.io is a valid alternative to SSE. SSE is preferred for the
suggestion generation endpoint because the client can use native `EventSource` without the Socket.io
client overhead. Socket.io events remain appropriate for AI peer awareness notifications and
`ai:suggestion:added` broadcasts to all room members.

---

### 5. Zustand Chat State — `apps/web`

| Package | Version | Purpose | Why |
|---------|---------|---------|-----|
| `zustand` | `^5.0.0` | Chat message store for ChatSidebar | Zustand 5 is fully compatible with React 19.2 (peer dep satisfied; concurrent rendering safe). Zero-boilerplate store; no Provider wrapper needed in App Router. Minimises re-renders: only components subscribed to changed slices re-render. |

**React 19 compatibility:** Zustand 5.0.x resolves the peer dependency conflicts that affected
earlier 4.5.x releases with React 19 RC. Current stable is `5.0.12` (HIGH confidence, verified
2026-03-29).

**Chat store pattern (with TypeScript, no `immer` middleware needed for this use case):**

```typescript
// apps/web/src/stores/chatStore.ts
import { create } from 'zustand'

interface ChatMessage {
  id: string
  role: 'user' | 'ai'
  content: string
  model: string
  timestamp: number
  streaming?: boolean
}

interface ChatStore {
  messages: ChatMessage[]
  isStreaming: boolean
  addMessage: (msg: ChatMessage) => void
  appendToken: (id: string, token: string) => void
  setStreaming: (v: boolean) => void
  clear: () => void
}

export const useChatStore = create<ChatStore>((set) => ({
  messages: [],
  isStreaming: false,
  addMessage: (msg) => set((s) => ({ messages: [...s.messages, msg] })),
  appendToken: (id, token) =>
    set((s) => ({
      messages: s.messages.map((m) =>
        m.id === id ? { ...m, content: m.content + token } : m
      ),
    })),
  setStreaming: (v) => set({ isStreaming: v }),
  clear: () => set({ messages: [], isStreaming: false }),
}))
```

`subscribeWithSelector` middleware is not needed for this use case. Add it only if a component
needs to react to a specific message ID changing without re-rendering on every token append.

---

## Installation Commands by Workspace

### `packages/ai-peer` — core AI logic

```bash
cd packages/ai-peer
npm install @anthropic-ai/sdk@^0.80.0 \
            y-websocket@^3.0.0 \
            ws@^8.18.0 \
            ollama@^0.6.3
npm install -D @types/ws@^8.18.1 \
               typescript@^6.0.2
```

After install, also add `yjs` and `y-protocols` as **peer deps** (not production deps) in
`packages/ai-peer/package.json` to document the requirement clearly — they will be resolved from
the monorepo root by workspace hoisting:

```json
{
  "peerDependencies": {
    "yjs": "^13.6.30",
    "y-protocols": "^1.0.7"
  }
}
```

### `apps/web` — chat UI

```bash
cd apps/web
npm install zustand@^5.0.0
```

### `apps/server` — no new runtime packages

No new runtime packages needed. The server imports `@itecify/ai-peer` as a workspace dep
(`"@itecify/ai-peer": "*"`). The `@anthropic-ai/sdk`, `y-websocket`, `ws`, and `ollama` packages
are resolved from `packages/ai-peer/node_modules` or the hoisted root.

Add `@itecify/ai-peer` to `apps/server`'s dependencies:

```bash
# In apps/server/package.json — add to dependencies:
"@itecify/ai-peer": "*"
```

---

## Version Compatibility Matrix

| Package | Version | Satisfies Peer Deps | Notes |
|---------|---------|---------------------|-------|
| `@anthropic-ai/sdk@0.80.0` | current stable | No peer deps | Ships own TS declarations; no `@types/` needed |
| `y-websocket@3.0.0` | current stable | `yjs` (any, satisfied by hoisted `^13.6.30`) | v3 removes bundled server; client unchanged; ws polyfill still works |
| `ws@8.18.0` | current stable | Node.js `>=8.3.0` — satisfied by Node 22 | Used only as `WebSocketPolyfill`, not as a server |
| `@types/ws@8.18.1` | current | dev dep | Matches `ws@8.x` API; last published Apr 2025 |
| `ollama@0.6.3` | current stable | No peer deps | Official JS client; ships TS types |
| `zustand@5.0.0` | current stable | `react@>=18.0.0` — satisfied by `react@19.2.4` | v5.0.12 is latest; `^5.0.0` resolves to it |
| `@anthropic-ai/sdk@0.80.0` — model string | — | — | Use `claude-sonnet-4-6` (current); `claude-sonnet-4-20250514` still works (legacy, not deprecated) |

---

## Alternatives Considered

| Category | Recommended | Alternative | Why Not |
|----------|-------------|-------------|---------|
| Claude streaming | `@anthropic-ai/sdk` messages.stream | Vercel AI SDK (`@ai-sdk/anthropic`) | Vercel AI SDK is an abstraction layer optimised for Next.js route handlers; the AI peer runs in `packages/ai-peer` (Node.js, not a Next.js route), so the extra abstraction buys nothing and adds a dep |
| Ollama client | `ollama` (official) | Raw `fetch` + NDJSON parser | Manual NDJSON parsing is error-prone on partial flushes; official client handles it |
| Ollama client | `ollama` (official) | `@langchain/ollama` | LangChain adds ~500KB of abstraction; overkill for a single provider |
| Server-side Y.js peer | `y-websocket` + `ws` | Custom WebSocket + y-protocols sync | Custom sync requires implementing the y-websocket protocol state machine (SyncStep1/SyncStep2/awareness update binary messages); y-websocket does this correctly |
| Server-side Y.js peer | `y-websocket` | `@hocuspocus/provider` | `@hocuspocus/provider` imports browser globals (`window`, `BroadcastChannel`); breaks in Node.js process |
| SSE transport | Native `res.write` | `express-sse` or `sse-express` packages | Zero benefit over native; Express 5 built-in streaming is sufficient |
| Chat state | `zustand` | React Context + useReducer | Context causes full subtree re-renders on every token append during streaming; Zustand only re-renders subscribed components |
| Chat state | `zustand` | Jotai / Recoil | Zustand 5 is simpler for a linear message list; Jotai shines for fine-grained atom graphs which chat state doesn't need |

---

## What NOT to Add

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| `@hocuspocus/provider` in `packages/ai-peer` | Browser-only package; breaks in Node.js AI peer process | `y-websocket@^3.0.0` + `ws` polyfill |
| `y-websocket@4.0.0-rc.*` (`syncstatus` tag) | RC requires `@y/y` (unreleased); breaks rest of yjs ecosystem | `y-websocket@^3.0.0` |
| `@ai-sdk/anthropic` | Abstraction over the Anthropic SDK designed for edge functions; adds unnecessary complexity inside `packages/ai-peer` | `@anthropic-ai/sdk` directly |
| `ollama-node` | Third-party, not the official library; less maintained | `ollama` (official, published by the Ollama org) |
| Duplicate `yjs` install in `packages/ai-peer` | Creates a second Y.js instance in the process; breaks CRDT merge with the human editor's doc | Declare as peerDependency; let root overrides enforce the singleton |
| `react-query` or `swr` for chat messages | Chat is a push model (SSE / Socket.io); query libraries are pull-oriented (polling/invalidation) | `zustand` store updated by EventSource/Socket.io listener |
| `immer` middleware in chat store | Overkill for a flat message array; immer overhead on every token append during streaming | Plain `set()` with spread |

---

## Environment Variables (new for v1.2)

Add to `.env.example` and `.env.local`:

```bash
# Claude API (required for primary AI provider)
ANTHROPIC_API_KEY="sk-ant-..."

# Ollama (optional fallback; default assumes local dev)
OLLAMA_HOST="http://localhost:11434"
OLLAMA_MODEL="codellama"          # or any installed model

# Internal service token for AI peer → Hocuspocus auth
# Generate with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
AI_PEER_SECRET="..."
```

---

## Sources

- [@anthropic-ai/sdk package.json on GitHub](https://github.com/anthropics/anthropic-sdk-typescript/blob/main/package.json) — version 0.80.0 — HIGH confidence
- [anthropic-sdk-typescript helpers.md](https://github.com/anthropics/anthropic-sdk-typescript/blob/main/helpers.md) — MessageStream API, events, abort — HIGH confidence
- [Anthropic Models Overview](https://platform.claude.com/docs/en/about-claude/models/overview) — `claude-sonnet-4-6` as current recommended; `claude-sonnet-4-20250514` as legacy — HIGH confidence (official docs, 2026-03-29)
- [y-websocket GitHub README](https://github.com/yjs/y-websocket/blob/master/README.md) — v3.0.0 current stable, ws polyfill usage, awareness API — HIGH confidence
- [y-websocket releases](https://github.com/yjs/y-websocket/releases) — v3.0.0 released April 2, 2025; v4 RC exists but unstable — HIGH confidence
- [ws npm package](https://www.npmjs.com/package/ws) — v8.20.0 latest (^8.18.0 range safe) — MEDIUM confidence (WebSearch, npm registry)
- [@types/ws](https://www.npmjs.com/package/@types/ws) — v8.18.1 latest, April 2025 — MEDIUM confidence (WebSearch)
- [ollama-js GitHub releases](https://github.com/ollama/ollama-js/releases) — v0.6.3 latest stable — HIGH confidence
- [ollama-js streaming docs](https://deepwiki.com/ollama/ollama-js/2.2-streaming-responses) — AsyncGenerator pattern, stream: true — MEDIUM confidence
- [zustand npm](https://www.npmjs.com/package/zustand) — v5.0.12 latest, React 19 compatible — HIGH confidence (WebSearch, multiple sources)
- [Mastering JS — Express SSE](https://masteringjs.io/tutorials/express/server-sent-events) — res.flushHeaders() + res.write() pattern — MEDIUM confidence (verified against MDN SSE spec)

---

*Stack research for: iTECify v1.2 — AI Peer Integration (Claude streaming, y-websocket peer, Ollama, SSE, Zustand)*
*Researched: 2026-03-29*
