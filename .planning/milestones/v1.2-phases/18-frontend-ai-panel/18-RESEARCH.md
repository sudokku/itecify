# Phase 18: Frontend AI Panel - Research

**Researched:** 2026-03-30
**Domain:** React UI components, Y.js observer pattern, Zustand, Socket.io client, react-syntax-highlighter
**Confidence:** HIGH

## Summary

Phase 18 builds four self-contained React components (`AIPanelTabs`, `SuggestionPanel`, `ChatSidebar`, `ModelSelector`) wired into the existing EditorShell right panel, plus a Zustand store and a small server-side `ai:abort` handler. All integration points have been verified against the actual Phase 17 outputs.

The most significant finding: the `ai:status` Socket.io event does NOT carry `suggestionId` — the event signature is `(projectId: string, status: 'thinking' | 'streaming' | 'done' | 'error')` only. ChatSidebar cannot learn the `suggestionId` from this event. It must use the HTTP POST route (`POST /api/ai/suggest` returns `{ suggestionId }`) to obtain the ID before it can observe the Y.Map entry for streaming. D-06 in CONTEXT.md already anticipated this — the HTTP route path is confirmed correct.

The abort mechanism uses `peer.destroy()` on the `AIPeer` instance. The current `AIPeer` has no separate `cancelSuggestion()` — `destroy()` sets `_destroyed = true`, flushes the active suggestion to `status: 'done'`, and tears down the Hocuspocus connection. This means abort terminates the full peer connection for the room, not just the active stream. The planner should note this side-effect and may choose to add a lighter `cancelStream()` method to `AIPeer` or accept the full peer teardown (PeerManager will re-create it on the next request).

Both `zustand` and `react-syntax-highlighter` are absent from the repo and must be installed. No `badge.tsx` exists in `apps/web/src/components/ui/` — badge must be implemented inline as confirmed in the UI-SPEC.

**Primary recommendation:** Use the HTTP route to get `suggestionId`, then observe `ydoc.getMap('ai-suggestions').get(suggestionId)` for streaming. Add a lightweight `cancelStream()` method to AIPeer rather than calling `destroy()` from the abort handler — this avoids full peer teardown on abort.

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** Two-tab layout (Suggestions | Chat) at the top of the AI section. No stacking, no toggles.
- **D-02:** Suggestions tab renders `SuggestionPanel` — full height, scrollable card list.
- **D-03:** Chat tab renders `ModelSelector` at top (compact), scrollable messages area, fixed input row at bottom with Send button. `ModelSelector` lives inside the Chat tab, not in the top bar.
- **D-04:** Phase 18 modifies `EditorShell.tsx` to replace the "AI Peer (coming soon)" placeholder with `<AIPanelTabs ydoc={ydoc} socket={socket} projectId={projectId} activeFilePath={activeFilePath} />`.
- **D-05:** Install `react-syntax-highlighter` + `@types/react-syntax-highlighter`. Use `vsDark` from `react-syntax-highlighter/dist/esm/styles/prism`. Each suggestion card renders code in `<SyntaxHighlighter language="typescript" style={vsDark}>` — read-only.
- **D-06:** ChatSidebar submits via `socket.emit('ai:suggest', { projectId, prompt, fileKey })`. Gets `suggestionId` back — via `ai:status` event if it includes it, or via HTTP POST if not. **Verified: use HTTP POST `/api/ai/suggest`** (confirmed `ai:status` does not carry `suggestionId`).
- **D-07:** Once `suggestionId` is known, ChatSidebar observes `ydoc.getMap('ai-suggestions').get(suggestionId)` for token-by-token streaming. The `code` field grows incrementally. ChatSidebar displays this as the AI response in the messages list.
- **D-08:** `fileKey` defaults to the currently active file path. If no file is open: Claude's discretion (empty string or `'untitled'`).
- **D-09:** Phase 18 adds an `ai:abort` handler to `apps/server/src/ai-socket.ts` inside `registerAISocket`. Payload: `{ projectId: string; suggestionId: string }`. Handler calls `PeerManager` to signal cancellation. PeerManager's `destroy()` flushes partial suggestion to `status: 'done'`.
- **D-10:** Add `'ai:abort': (payload: { projectId: string; suggestionId: string }) => void` to `ClientToServerEvents` in `packages/shared/src/socket-events.ts`.
- **D-11:** Abort button visible only while status is `'streaming'`. Disappears when streaming completes or is aborted.
- **D-12:** Install `zustand`. Create `apps/web/src/lib/ai/useAIStore.ts`. Store shape: `selectedModel: AIModel`, `setSelectedModel`, `chatMessages: ChatMessage[]`, `addMessage`, `clearMessages`. No `persist` middleware — session-ephemeral. Default `selectedModel: 'claude-sonnet-4-6'`.
- **D-13:** All other state (active tab, streaming progress per suggestion, Y.Map observer refs) stays in local React state.
- **D-14:** Suggestion card shows: status badge, `react-syntax-highlighter` code preview (max ~20 lines, `max-h-40` scrollable within card), explanation text (hidden if empty), model name, Accept/Reject buttons. Accepted/rejected suggestions collapse into a "History" section.

### Claude's Discretion

- Exact tab component implementation — use simple button-based tab bar (no shadcn Tabs) consistent with existing Zinc style
- Whether `AIPanelTabs` is a wrapper component or tab logic lives directly in EditorShell (wrapper component preferred per CONTEXT domain section)
- `fileKey` fallback when no file is active (empty string or `'untitled'`)
- How the abort button visually indicates cancellation (spinner while streaming, then clears)
- Height split between AIPanelTabs and TerminalPanel (keep both `flex-1`)
- Whether to add `cancelStream()` to AIPeer or call `destroy()` from abort handler

### Deferred Ideas (OUT OF SCOPE)

- Suggestion card edit flow (inline Monaco diff) — v2+
- Per-hunk accept/reject — v2+
- Chat history persistence (Y.Doc or PostgreSQL) — v2+
- AI "thinking" awareness broadcast (`isThinking: true`) — v2+
- sandbox:error → auto-fix pre-population — Milestone 2
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| UI-01 | User can view `SuggestionPanel` that observes `Y.Map("ai-suggestions")` and renders suggestion cards (most-recent first) showing status badge, syntax-highlighted code preview, explanation text, model used, and accept/edit/reject action buttons for pending suggestions; accepted/rejected suggestions collapse into a history section | Y.Map.observe() pattern confirmed; `AISuggestion` shape verified in yjs-schema.ts; accept calls `POST /api/ai/accept`; reject calls `POST /api/ai/reject` |
| UI-02 | User can type a message in `ChatSidebar`, submit it as an AI request, see a streaming token-by-token response displayed in real time (with an abort button), and have completed messages stored in a session-ephemeral Zustand store (no `persist` middleware); the active file's content is injected as context with each request | HTTP POST to get `suggestionId` confirmed; Y.Map streaming observation pattern verified; Zustand 5.x create() API verified; abort via `ai:abort` Socket.io event |
| UI-03 | User can open `ModelSelector` and see real-time provider availability (green/red indicator) fetched via 30-second polling of `GET /api/ai/status`; the selected model is stored in the Zustand store and sent with every AI request | `GET /api/ai/status` returns `{ providers: { claude: 'available' | 'unavailable' | 'fallback' } }` — verified in ai.router.ts; `AIModel` union confirmed in ai-types.ts |
</phase_requirements>

---

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| zustand | 5.0.12 | Client state (selectedModel, chatMessages) | Session-ephemeral store; no hydration issues; locked in D-12 |
| react-syntax-highlighter | 16.1.1 | Syntax-highlighted code previews in suggestion cards | Locked in D-05; vsDark Prism theme |
| @types/react-syntax-highlighter | 15.5.13 | TypeScript types for react-syntax-highlighter | Companion package for TS strict mode |
| yjs | ^13.6.30 | Y.Map observation for streaming content | Already installed; used for Y.Map.observe() |
| socket.io-client | ^4.8.3 | ai:suggest emit, ai:abort emit, ai:status listen | Already installed; passed as prop from EditorShell |

### Supporting (already installed)

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| @itecify/shared | * | YDOC_KEYS, AISuggestion, AIModel, ClientToServerEvents | All AI component type imports |
| lucide-react | ^1.7.0 | Icons (Send, Square for abort, ChevronDown for model selector) | Consistent with existing UI |
| tailwind-merge + clsx | installed | cn() utility for class merging | Already available via @/lib/utils |

### Installation

```bash
cd /Users/radu/Developer/itecify/apps/web
npm install zustand react-syntax-highlighter
npm install --save-dev @types/react-syntax-highlighter
```

**Version verification (npm registry, 2026-03-30):**
- `zustand`: latest is `5.0.12` (with `5.0.0-rc.1` as next tag)
- `react-syntax-highlighter`: latest is `16.1.1`
- `@types/react-syntax-highlighter`: latest is `15.5.13`

---

## Architecture Patterns

### Recommended File Structure

```
apps/web/src/
├── components/editor/
│   ├── AIPanelTabs.tsx          # Tab container (Suggestions | Chat)
│   ├── SuggestionPanel.tsx      # Y.Map observer, suggestion cards
│   ├── ChatSidebar.tsx          # Streaming chat UI, abort button
│   └── ModelSelector.tsx        # 30s polling, provider status dots
└── lib/ai/
    └── useAIStore.ts             # Zustand store (selectedModel + chatMessages)
```

### Pattern 1: Y.Map Observer for Reactive Suggestions

**What:** Observe `ydoc.getMap(YDOC_KEYS.AI_SUGGESTIONS)` for changes. On each observe event, rebuild the full suggestion list from map entries.
**When to use:** SuggestionPanel needs real-time updates when AI writes new tokens or status changes.

```typescript
// Source: verified against yjs-schema.ts and Y.js observe API
useEffect(() => {
  const suggestionsMap = ydoc.getMap<AISuggestion>(YDOC_KEYS.AI_SUGGESTIONS)
  const handler = () => {
    const entries = Array.from(suggestionsMap.entries())
      .map(([, v]) => v)
      .sort((a, b) => b.timestamp - a.timestamp) // most-recent first
    setSuggestions(entries)
  }
  suggestionsMap.observe(handler)
  handler() // initial read
  return () => suggestionsMap.unobserve(handler)
}, [ydoc])
```

### Pattern 2: Zustand Store (No Persist)

**What:** Create store with `create<AIStore>()`. No `persist` middleware — confirmed required by D-12 and REQUIREMENTS.md (persist causes Next.js 15/16 App Router hydration errors per Zustand issue #1377).
**When to use:** `selectedModel` and `chatMessages` state shared between ChatSidebar and ModelSelector.

```typescript
// Source: Zustand 5.x API + CONTEXT.md D-12
import { create } from 'zustand'
import type { AIModel } from '@itecify/shared'

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  status: 'streaming' | 'done' | 'error'
}

interface AIStore {
  selectedModel: AIModel
  setSelectedModel: (model: AIModel) => void
  chatMessages: ChatMessage[]
  addMessage: (msg: ChatMessage) => void
  clearMessages: () => void
}

export const useAIStore = create<AIStore>()((set) => ({
  selectedModel: 'claude-sonnet-4-6',
  setSelectedModel: (model) => set({ selectedModel: model }),
  chatMessages: [],
  addMessage: (msg) => set((s) => ({ chatMessages: [...s.chatMessages, msg] })),
  clearMessages: () => set({ chatMessages: [] }),
}))
```

### Pattern 3: react-syntax-highlighter with vsDark Prism

**What:** Import `SyntaxHighlighter` from `react-syntax-highlighter` (Prism variant) and `vsDark` style.
**When to use:** Every suggestion card code preview. Read-only, no interaction.

```typescript
// Source: CONTEXT.md D-05; verified package exports
import SyntaxHighlighter from 'react-syntax-highlighter'
import { vsDark } from 'react-syntax-highlighter/dist/esm/styles/prism'

// Inside suggestion card:
<div className="max-h-40 overflow-y-auto font-mono text-[13px]">
  <SyntaxHighlighter language="typescript" style={vsDark} customStyle={{ margin: 0 }}>
    {suggestion.code}
  </SyntaxHighlighter>
</div>
```

### Pattern 4: ChatSidebar Streaming Flow (HTTP + Y.Map)

**What:** Two-step process: (1) POST to get `suggestionId`, (2) observe Y.Map entry for `code` field growth.
**When to use:** ChatSidebar submit handler. Critical: `ai:status` event does NOT carry `suggestionId` — must use HTTP POST.

```typescript
// Source: verified against ai.router.ts and socket-events.ts
async function handleSubmit(prompt: string) {
  // Step 1: fire suggest via Socket.io to join room for ai:status events
  socket.emit('ai:suggest', { projectId, prompt, fileKey: activeFilePath ?? '' })

  // Step 2: get suggestionId via HTTP (socket emit does not return it)
  const res = await fetch('/api/ai/suggest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ projectId, prompt, fileKey: activeFilePath ?? '' }),
  })
  const { suggestionId } = await res.json()

  // Step 3: add placeholder message, observe Y.Map for streaming content
  addMessage({ id: suggestionId, role: 'assistant', content: '', status: 'streaming' })
  // observe ydoc.getMap(YDOC_KEYS.AI_SUGGESTIONS).get(suggestionId) for content updates
}
```

**Alternative — socket-only approach:** Emit `ai:suggest` once, then poll Y.Map for the new entry to appear (no known suggestionId upfront). This is more complex and races against the entry being created. The HTTP POST approach is simpler and deterministic.

### Pattern 5: 30-Second Polling with useEffect + setInterval

**What:** `setInterval` inside `useEffect` with cleanup. Fetches `GET /api/ai/status` on mount and every 30 seconds.
**When to use:** ModelSelector provider availability indicator.

```typescript
// Source: verified against ai.router.ts response shape
useEffect(() => {
  async function poll() {
    const res = await fetch('/api/ai/status')
    const data = await res.json()
    // data.providers.claude: 'available' | 'unavailable' | 'fallback'
    setProviderStatus(data.providers)
  }
  poll()
  const id = setInterval(poll, 30_000)
  return () => clearInterval(id)
}, [])
```

### Pattern 6: dynamic import with ssr:false for AIPanelTabs

**What:** Since `AIPanelTabs` uses socket props and Y.Doc (browser-only), wrap in `next/dynamic` with `{ ssr: false }` in EditorShell. Matches existing TerminalPanel pattern.
**When to use:** EditorShell.tsx wiring.

```typescript
// Source: Next.js 16 lazy-loading.md (node_modules/next/dist/docs/01-app/02-guides/lazy-loading.md)
// Note: ssr:false only valid in Client Components (EditorShell is already 'use client')
const AIPanelTabs = dynamic(
  () => import('./AIPanelTabs').then((m) => ({ default: m.AIPanelTabs })),
  { ssr: false },
)
```

### Pattern 7: ai:abort Server Handler

**What:** Add handler inside `registerAISocket`'s `io.on('connection')` callback. Calls `peerManager.getOrCreate(projectId)` then calls `peer.destroy()` (or a new `peer.cancelStream()` if added to AIPeer).
**When to use:** When user clicks Abort in ChatSidebar.

```typescript
// Source: verified against ai-socket.ts registerAISocket structure
socket.on('ai:abort', async ({ projectId, suggestionId }) => {
  try {
    const peer = await peerManager.getOrCreate(projectId)
    // Option A: full teardown (current AIPeer API)
    peer.destroy()
    // Option B: add peer.cancelStream(suggestionId) to AIPeer for lighter abort
  } catch (err) {
    console.error('[ai-socket] ai:abort error:', err)
  }
})
```

### Pattern 8: Inline Badge (no shadcn Badge component)

**What:** `badge.tsx` does not exist in `apps/web/src/components/ui/`. Implement inline as confirmed in UI-SPEC.
**When to use:** Status badge on suggestion cards and streaming indicator.

```typescript
// Source: 18-UI-SPEC.md component inventory note
<span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium bg-violet-500/20 text-violet-400">
  Streaming
</span>
```

### Anti-Patterns to Avoid

- **Calling `io()` inside AI components:** Socket is owned by EditorShell and passed as prop. Never create a new socket connection inside `AIPanelTabs`, `ChatSidebar`, or any child component.
- **Using `zustand/middleware/persist`:** Causes Next.js 16 App Router hydration errors. Session-ephemeral only per D-12.
- **Relying on `ai:status` to carry `suggestionId`:** Confirmed it does not — see socket-events.ts line 7. Must use HTTP POST.
- **Calling `react-syntax-highlighter` in SSR context without guard:** Import via dynamic or inside 'use client' component. `SyntaxHighlighter` itself is safe in client components but avoid server-side rendering of the heavy bundle.
- **Shadcn Tabs component:** Not installed. Use button-based tab bar per CONTEXT.md Claude's Discretion.
- **Installing Badge via shadcn CLI during build:** Implement inline — do not call `npx shadcn add badge`.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Syntax-highlighted code preview | Custom tokenizer/highlighter | `react-syntax-highlighter` with `vsDark` Prism | 200+ languages, correct token handling, theme system |
| Client-side global state | Context + useReducer | `zustand` | Zero boilerplate, no Provider wrapping, stable across re-renders |
| Real-time suggestion updates | Polling Y.Map on interval | `Y.Map.observe()` | Event-driven, O(1) overhead, fires only on actual changes |
| Provider availability display | Custom fetch + manual refresh | `useEffect` + `setInterval(30000)` | Simple; polling is explicitly sufficient per requirements |
| Token streaming in chat | Custom SSE or WebSocket stream | Y.Map.observe() on the `code` field | Server already writes tokens to Y.Map incrementally; observe is zero-setup |

**Key insight:** The streaming infrastructure is already built in Phase 17 — `AIPeer.streamSuggestion()` writes tokens to the Y.Map incrementally. The frontend only needs to observe the map entry. Do not build a separate streaming pipe.

---

## Runtime State Inventory

Step 2.5: SKIPPED — Phase 18 is a greenfield frontend phase, not a rename/refactor/migration. No runtime state inventory required.

---

## Environment Availability Audit

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | npm install | Yes | v22.2.0 | — |
| `zustand` npm package | useAIStore.ts | Not installed | — | Must install |
| `react-syntax-highlighter` npm package | SuggestionPanel.tsx | Not installed | — | Must install |
| `@types/react-syntax-highlighter` npm package | TypeScript types | Not installed | — | Must install |
| `POST /api/ai/suggest` endpoint | ChatSidebar submit | Yes (Phase 17) | — | — |
| `GET /api/ai/status` endpoint | ModelSelector polling | Yes (Phase 16) | — | — |
| `ai:suggest` Socket.io event | ChatSidebar socket emit | Yes (Phase 17) | — | — |
| `Y.Map("ai-suggestions")` | SuggestionPanel, ChatSidebar | Yes (Phase 15 schema) | — | — |
| `ydoc` + `socket` props in EditorShell | AIPanelTabs wiring | Yes (EditorShell.tsx) | — | — |

**Missing dependencies with no fallback:**
- `zustand` — must install before implementing useAIStore.ts
- `react-syntax-highlighter` — must install before implementing SuggestionPanel.tsx
- `@types/react-syntax-highlighter` — must install for TypeScript strict mode

**Missing dependencies with fallback:**
- None.

---

## Common Pitfalls

### Pitfall 1: ai:status Does Not Carry suggestionId

**What goes wrong:** ChatSidebar listens on `ai:status` event expecting a `suggestionId` in the payload, never gets one, streaming observation never starts.
**Why it happens:** The `ai:status` event signature is `(projectId: string, status: string)` only — verified in `packages/shared/src/socket-events.ts` line 7 and `apps/server/src/ai-socket.ts`. The `suggestionId` is only available as the return value of `triggerSuggestion()` which is surfaced via HTTP POST response body.
**How to avoid:** ChatSidebar must call `POST /api/ai/suggest` (or both the socket emit AND the HTTP POST for room-joining + suggestionId) to obtain `suggestionId` before starting Y.Map observation.
**Warning signs:** ChatSidebar submit handler only emits `ai:suggest` socket event and never starts the Y.Map observer.

### Pitfall 2: peer.destroy() Tears Down Full Peer Connection on Abort

**What goes wrong:** Calling `peer.destroy()` from the `ai:abort` handler destroys the entire `AIPeer` instance (Hocuspocus connection, awareness), not just the active stream. Subsequent AI requests for the same project will require a full reconnect via `peerManager.getOrCreate()`.
**Why it happens:** `AIPeer` has no `cancelStream()` method — only `destroy()`. `destroy()` sets `_destroyed = true` and calls `provider.destroy()` + `wsProvider.destroy()`.
**How to avoid:** Two options: (a) Add a lightweight `cancelStream()` method to `AIPeer` that sets `_destroyed = true` without tearing down the Hocuspocus connection, OR (b) Accept full teardown (PeerManager will re-create the peer on next request within 30s idle window). Option (a) is recommended for better UX.
**Warning signs:** After abort, the AI peer disappears from the awareness bar and the next AI request has 1-2s reconnect delay.

### Pitfall 3: React StrictMode Double-Invocation of Y.Map.observe()

**What goes wrong:** In development with React StrictMode, `useEffect` runs twice. If the Y.Map observer is registered twice, state updates fire twice per change.
**Why it happens:** React 18+ StrictMode double-invokes effects in development to detect side effects.
**How to avoid:** Always return the `unobserve` cleanup in the `useEffect` return function. The double-invocation pattern is: mount → cleanup → remount. If cleanup properly calls `unobserve`, only one observer is active at a time.
**Warning signs:** Suggestion list shows duplicates in development, or streaming content appears doubled.

### Pitfall 4: Calling socket.emit() Before Socket Joins AI Room

**What goes wrong:** ChatSidebar emits `ai:suggest` but does not receive `ai:status` events because the socket is not in the project room.
**Why it happens:** `registerAISocket`'s `ai:suggest` handler calls `socket.join(projectId)` — so the first emit causes the join. But if `ai:abort` fires before any `ai:suggest`, the socket may not be in the room.
**How to avoid:** The `ai:suggest` socket event handler already does `await socket.join(projectId)` on the server. This is correct — the first `ai:suggest` will auto-join the room. No extra client-side room join needed. For `ai:abort`, the socket is already joined from the preceding `ai:suggest`.
**Warning signs:** `ai:status` events never arrive at the client after submitting.

### Pitfall 5: react-syntax-highlighter SSR Bundle Size

**What goes wrong:** Importing `react-syntax-highlighter` at the module level in a component that could be server-rendered causes large bundle inclusion on the server.
**Why it happens:** The library includes syntax definitions for 200+ languages and is not tree-shakeable.
**How to avoid:** All four AI components should use `'use client'` directive. `AIPanelTabs` is dynamically imported with `{ ssr: false }` from EditorShell (already 'use client'). Since EditorShell is already a client component, the `ssr:false` guard on the dynamic import is belt-and-suspenders — verify it is applied.
**Warning signs:** Build warnings about large client bundles, or next dev showing syntax highlighter in server component graph.

### Pitfall 6: Zustand Store in Server Component Context

**What goes wrong:** If any component importing `useAIStore` is accidentally rendered as a Server Component, Next.js throws an error about hooks in server components.
**Why it happens:** Zustand's `create()` uses React hooks internally.
**How to avoid:** All AI components must have `'use client'` at the top. `useAIStore.ts` itself does not need `'use client'` but the consuming component does. Since `AIPanelTabs` is dynamically imported with `ssr: false`, all its children are client-only.
**Warning signs:** "You're importing a component that needs useState" error at build time.

---

## Code Examples

### Zustand 5.x create() API

```typescript
// Source: Zustand 5.x — no longer requires (set) => ({}) wrapper difference vs v4
// In v5 the API is identical for basic usage:
import { create } from 'zustand'

export const useAIStore = create<AIStore>()((set) => ({
  selectedModel: 'claude-sonnet-4-6' as AIModel,
  setSelectedModel: (model) => set({ selectedModel: model }),
  chatMessages: [],
  addMessage: (msg) => set((s) => ({ chatMessages: [...s.chatMessages, msg] })),
  clearMessages: () => set({ chatMessages: [] }),
}))
```

### Y.Map observe cleanup pattern

```typescript
// Source: verified against useFileTree.ts and EditorShell.tsx observer patterns in project
useEffect(() => {
  const map = ydoc.getMap<AISuggestion>(YDOC_KEYS.AI_SUGGESTIONS)
  const handler = () => {
    // rebuild state from map
  }
  map.observe(handler)
  handler() // read initial state
  return () => map.unobserve(handler) // MUST clean up
}, [ydoc])
```

### AISuggestion shape (from yjs-schema.ts)

```typescript
interface AISuggestion {
  id: string
  file: string
  lineStart: number
  lineEnd: number
  code: string             // grows incrementally during streaming
  model: AIModel
  timestamp: number
  status: 'pending' | 'accepted' | 'rejected' | 'streaming' | 'done'
  explanation?: string
  author?: string
  contextHash?: string
}
```

### GET /api/ai/status response shape (from ai.router.ts)

```typescript
// Response: { providers: { claude: 'available' | 'unavailable' | 'fallback' } }
const claudeStatus: AIProviderStatus =
  process.env.ANTHROPIC_API_KEY?.trim() ? 'available' : 'unavailable'
res.json({ providers: { claude: claudeStatus } })
```

### ai:abort — ClientToServerEvents addition

```typescript
// Add to packages/shared/src/socket-events.ts ClientToServerEvents:
'ai:abort': (payload: { projectId: string; suggestionId: string }) => void
```

### EditorShell wiring (replace lines 254-259)

```typescript
// Replace:
// <div className="flex-1 flex flex-col items-center justify-center border-b border-border">
//   <span className="text-sm font-medium text-foreground">AI Peer</span>
//   <span className="text-xs text-muted-foreground mt-1">(coming soon)</span>
// </div>

// With (dynamic import with ssr:false, per TerminalPanel pattern):
const AIPanelTabs = dynamic(
  () => import('./AIPanelTabs').then((m) => ({ default: m.AIPanelTabs })),
  { ssr: false },
)

// In JSX:
{socket && ydoc && (
  <AIPanelTabs
    ydoc={ydoc}
    socket={socket}
    projectId={projectId}
    activeFilePath={activeFilePath}
  />
)}
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Zustand `persist` middleware for chat state | Session-ephemeral only (no persist) | Next.js 15+ App Router | `persist` causes hydration errors in App Router; use `create()` without middleware |
| Zustand v4 `create<T>()((set) => ...)` | Zustand v5 same API (no breaking change for basic stores) | Zustand 5.0 | No migration needed for basic create() usage |
| react-syntax-highlighter default (highlight.js) | Prism variant (`react-syntax-highlighter/dist/esm/styles/prism`) | Ongoing | Prism has better TypeScript support and vsDark theme |

**Deprecated/outdated:**
- `NEXTAUTH_*` env var prefix: replaced by `AUTH_*` prefix in Auth.js v5 — not relevant for Phase 18 but noted as project-wide convention
- `ssr: false` in Server Components: Not supported — only valid in Client Components (confirmed in Next.js 16 docs)

---

## Open Questions

1. **Should `ai:abort` call `peer.destroy()` or a new `peer.cancelStream()`?**
   - What we know: `AIPeer` only has `destroy()` which tears down the full Hocuspocus connection. `PeerManager.getOrCreate()` will re-create the peer on next request.
   - What's unclear: Whether the 1-2s reconnect delay after abort is acceptable UX, and whether the peer disappearing from awareness during abort causes issues.
   - Recommendation: Add `cancelStream()` to `AIPeer` that sets `_destroyed = true` + flushes the active suggestion to `status: 'done'` WITHOUT calling `provider.destroy()`. This is a 5-line addition and avoids full teardown. The planner should include this as a task in the server-side plan.

2. **ChatSidebar: should it use socket emit + HTTP POST, or HTTP POST only?**
   - What we know: `socket.emit('ai:suggest')` causes the server to call `socket.join(projectId)`, which is needed to receive `ai:status` broadcasts. The HTTP POST `/api/ai/suggest` returns `{ suggestionId }` but does not join the socket to a room.
   - What's unclear: Whether `ai:status` broadcasts are actually needed by ChatSidebar (it can drive state from Y.Map observation alone), or if they are useful for showing a "thinking..." skeleton.
   - Recommendation: Use socket emit (for room join + `ai:status` events to show thinking/streaming UI state) AND HTTP POST (to get `suggestionId`). Both are needed for full UX.

3. **How does SuggestionPanel trigger accept/reject — Socket.io or HTTP?**
   - What we know: `POST /api/ai/accept` and `POST /api/ai/reject` exist in ai.router.ts. There are no `ai:accept` or `ai:reject` Socket.io events.
   - Recommendation: Use HTTP POST for accept/reject. The Y.Map will update automatically via `AIPeer.acceptSuggestion()` / `rejectSuggestion()` on the server side, which SuggestionPanel observes.

---

## Project Constraints (from CLAUDE.md)

- **Monorepo:** npm workspaces — install packages with `cd apps/web && npm install`, not at root
- **Two-port architecture:** Port 3001 = Hocuspocus only; Port 3002 = Express + Socket.io. AI panel uses port 3002.
- **Shared types:** All types in `packages/shared/src/` imported as `@itecify/shared`
- **TypeScript strict mode, ES2022 target**
- **shadcn/ui components at `apps/web/src/components/ui/`** — do not create new UI primitives outside this path without good reason
- **No hardcoded API keys** — all keys via environment variables
- **Auth.js v5:** `AUTH_*` env prefix — not relevant for these components (no auth in AI panel components)
- **`'use client'` + `useRef` pattern** for browser-only components (TerminalPanel is the reference)
- **Socket.io client owned in EditorShell, passed as prop** — do NOT call `io()` inside AI components
- **Dynamic import with `{ ssr: false }`** for browser-only API consumers at render time

---

## Sources

### Primary (HIGH confidence)

- `/Users/radu/Developer/itecify/apps/server/src/ai-socket.ts` — confirmed `ai:status` payload shape, `triggerSuggestion` return value, `registerAISocket` structure
- `/Users/radu/Developer/itecify/packages/shared/src/socket-events.ts` — confirmed `ai:status` signature (no `suggestionId`), `ClientToServerEvents` shape for `ai:abort` addition
- `/Users/radu/Developer/itecify/packages/shared/src/yjs-schema.ts` — confirmed `AISuggestion` shape, `YDOC_KEYS` constants
- `/Users/radu/Developer/itecify/packages/shared/src/ai-types.ts` — confirmed `AIModel` union, `AIProviderStatus` type
- `/Users/radu/Developer/itecify/apps/server/src/routes/ai.router.ts` — confirmed `GET /api/ai/status` response shape, `POST /api/ai/suggest|accept|reject` signatures
- `/Users/radu/Developer/itecify/apps/server/src/ai-socket.ts` + `/Users/radu/Developer/itecify/packages/ai-peer/src/AIPeer.ts` + `PeerManager.ts` — confirmed abort mechanism via `destroy()`
- `/Users/radu/Developer/itecify/apps/web/src/components/editor/EditorShell.tsx` — confirmed exact placeholder location (lines 254-259), `ydoc`, `socket`, `projectId`, `activeFilePath` availability
- `/Users/radu/Developer/itecify/node_modules/next/dist/docs/01-app/02-guides/lazy-loading.md` — confirmed `ssr: false` valid in Client Components, `next/dynamic` API unchanged in Next.js 16
- npm registry (2026-03-30): `zustand@5.0.12`, `react-syntax-highlighter@16.1.1`, `@types/react-syntax-highlighter@15.5.13`

### Secondary (MEDIUM confidence)

- `.planning/phases/18-frontend-ai-panel/18-UI-SPEC.md` — component inventory, layout contract, confirmed badge must be inline
- `.planning/phases/18-frontend-ai-panel/18-CONTEXT.md` — all locked decisions
- `.planning/REQUIREMENTS.md` §UI-01, UI-02, UI-03 — exact acceptance criteria

### Tertiary (LOW confidence)

- Zustand issue #1377 (referenced in REQUIREMENTS.md) — `persist` middleware causes Next.js hydration errors. Not independently verified against current Zustand docs but explicitly cited in project requirements and CONTEXT.md as confirmed.

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — versions verified against npm registry; all packages confirmed not installed
- Architecture: HIGH — integration points verified against actual Phase 17 source files
- Pitfalls: HIGH — ai:status payload verified from source; abort mechanism verified from AIPeer.ts
- Environment availability: HIGH — checked with `ls node_modules/` directly

**Research date:** 2026-03-30
**Valid until:** 2026-04-30 (stable ecosystem; no fast-moving dependencies)
