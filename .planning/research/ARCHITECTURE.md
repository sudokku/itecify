# Architecture Research

**Domain:** Real-time collaborative code editor — milestone v1.1 integration (Hocuspocus + Monaco + Auth.js v5)
**Researched:** 2026-03-28
**Confidence:** HIGH (all critical integration points verified against official Hocuspocus, Auth.js, and y-monaco docs)

---

## Context: What Already Exists vs What This Milestone Adds

| Layer | Existing (Phase 01) | This Milestone Adds |
|-------|---------------------|---------------------|
| Port 3001 | Stub: bare `createServer().listen(3001)` | Full Hocuspocus Server with SQLite + JWT auth |
| Port 3002 | Stub: bare `createServer().listen(3002)` | Unchanged — Dev 2 scope |
| apps/web | Next.js 15, Tailwind, shadcn/ui shell | Auth.js v5, Monaco+Y.js editor, file tree, presence |
| packages/shared | YDOC_KEYS, FileNode, AISuggestion, socket events, constants | Unchanged — read-only contracts |
| PostgreSQL + Prisma | User, Project, Session models | Add Account model (OAuth requires it) |

---

## System Overview

```
┌───────────────────────────────────────────────────────────────────────────┐
│                        Browser (port 3000 — Next.js)                       │
│                                                                             │
│  ┌──────────────────────┐   ┌────────────────────────────────────────────┐ │
│  │  Server Components   │   │  "use client" — CollaborativeEditor        │ │
│  │                      │   │                                            │ │
│  │  auth() → session    │   │  ┌─────────────┐  ┌─────────────────────┐ │ │
│  │  middleware → guard  │   │  │ MonacoPane  │  │  FileTree sidebar   │ │ │
│  │  dashboard           │   │  │ (dynamic,   │  │  Y.Array CRUD on    │ │ │
│  │  editor/[id] layout  │   │  │  ssr:false) │  │  YDOC_KEYS.FILE_TREE│ │ │
│  └──────────────────────┘   │  └──────┬──────┘  └─────────┬───────────┘ │ │
│                              │  MonacoBinding          Y.Array ops        │ │
│                              │         │                   │              │ │
│                              │  ┌──────▼───────────────────▼────────────┐ │ │
│                              │  │       Y.Doc (local CRDT)               │ │ │
│                              │  │  files (Y.Map<Y.Text>)                 │ │ │
│                              │  │  fileTree (Y.Array<FileNode>)          │ │ │
│                              │  │  ai-suggestions (Y.Map) — placeholder  │ │ │
│                              │  │  metadata (Y.Map)                      │ │ │
│                              │  └────────────────┬───────────────────────┘ │ │
│                              │                   │                          │ │
│                              │  HocuspocusProvider({ token, name, doc })   │ │
│                              │  token ← GET /api/auth/ws-token             │ │
│                              │                   │                          │ │
│                              │  PresenceBar      │                          │ │
│                              │  reads awareness  │                          │ │
│                              └───────────────────┼──────────────────────────┘ │
└──────────────────────────────────────────────────┼──────────────────────────┘
                                                    │ WS :3001
                                      ┌─────────────▼──────────────┐
                                      │  Hocuspocus Server          │
                                      │  (apps/server port 3001)    │
                                      │                              │
                                      │  onAuthenticate(token)       │
                                      │  → jwtVerify(AUTH_SECRET)    │
                                      │  → return { user }           │
                                      │                              │
                                      │  onLoadDocument              │
                                      │  → SQLite fetch              │
                                      │  → seed Y.Doc if new doc     │
                                      │                              │
                                      │  onChange (debounced)        │
                                      │  → SQLite store              │
                                      │                              │
                                      │  onAwarenessUpdate           │
                                      │  → broadcast { name, color } │
                                      └──────────────┬───────────────┘
                                                     │
                                             ┌───────▼───────┐
                                             │  SQLite        │
                                             │  db.sqlite     │
                                             │  (Y.Doc state) │
                                             └───────────────┘

Separate (UNCHANGED):
  Port 3002  — Express+Socket.io stub (Dev 2 fills this)
  Port 5432  — PostgreSQL via Prisma (User, Project, Account, Session)
```

---

## Component Responsibilities

| Component | Status | Responsibility | Contract |
|-----------|--------|----------------|----------|
| `apps/server/src/hocuspocus.ts` | REPLACE stub | Full Hocuspocus Server: JWT auth, SQLite persistence, Y.Doc seeding | Imports `YDOC_KEYS` from `@itecify/shared`; verifies JWT signed with `AUTH_SECRET` |
| `apps/server/src/express.ts` | UNCHANGED | Express stub — Dev 2 scope | Do not touch |
| `apps/web/src/auth.ts` | NEW | Auth.js v5 config: GitHub OAuth, Prisma adapter, JWT strategy, jwt/session callbacks | Exports `auth`, `handlers`, `signIn`, `signOut` |
| `apps/web/src/middleware.ts` | NEW | Route protection — unauthenticated → redirect `/login` | Wraps `auth` export; guards `/dashboard`, `/editor/*` |
| `apps/web/src/app/api/auth/[...nextauth]/route.ts` | NEW | OAuth callback handler | Re-exports `handlers` from `auth.ts` |
| `apps/web/src/app/api/auth/ws-token/route.ts` | NEW | Issues short-lived signed JWT for Hocuspocus | Reads `auth()` session, signs HS256 with `AUTH_SECRET` via `jose` |
| `apps/web/src/components/editor/CollaborativeEditor.tsx` | NEW | HocuspocusProvider + Y.Doc glue; owns provider lifecycle | Fetches ws-token, creates provider, passes awareness + ydoc to children |
| `apps/web/src/components/editor/MonacoPane.tsx` | NEW | Monaco editor + `y-monaco` MonacoBinding; awareness cursor rendering | `"use client"`, loaded via `dynamic(..., { ssr: false })` |
| `apps/web/src/components/editor/PresenceBar.tsx` | NEW | Renders connected user avatars from awareness states | Listens to `awarenessUpdate` on provider; `"use client"` |
| `apps/web/src/components/file-tree/FileTree.tsx` | NEW | File tree CRUD via `fileTree` Y.Array | Uses `YDOC_KEYS.FILE_TREE` and `FileNode` from `@itecify/shared`; `"use client"` |
| `apps/web/src/app/editor/[id]/page.tsx` | REPLACE stub | Editor layout with placeholder panels for terminal (Dev 2) and AI (Dev 3) | Server Component; passes session user data to CollaborativeEditor |
| `packages/shared/*` | UNCHANGED | Integration contracts (YDOC_KEYS, FileNode, constants) | Read-only this milestone |

---

## Recommended Project Structure

```
apps/
├── server/
│   └── src/
│       ├── hocuspocus.ts          # REPLACE — full Server config
│       └── express.ts             # UNCHANGED — Dev 2
│
└── web/
    └── src/
        ├── auth.ts                # NEW — Auth.js v5 root config
        ├── middleware.ts          # NEW — route protection
        ├── app/
        │   ├── api/
        │   │   └── auth/
        │   │       ├── [...nextauth]/
        │   │       │   └── route.ts  # NEW — OAuth handlers
        │   │       └── ws-token/
        │   │           └── route.ts  # NEW — issues WS JWT for Hocuspocus
        │   ├── (auth)/
        │   │   ├── layout.tsx        # EXISTING stub — unchanged
        │   │   └── login/
        │   │       └── page.tsx      # NEW — GitHub OAuth sign-in
        │   ├── (dashboard)/
        │   │   ├── layout.tsx        # EXISTING stub — unchanged
        │   │   └── dashboard/
        │   │       └── page.tsx      # NEW — project list + create
        │   └── editor/
        │       └── [id]/
        │           └── page.tsx      # REPLACE stub — full editor layout
        └── components/
            ├── ui/                   # EXISTING — shadcn components, unchanged
            ├── editor/
            │   ├── CollaborativeEditor.tsx  # NEW — provider glue
            │   ├── MonacoPane.tsx           # NEW — monaco + y-monaco binding
            │   └── PresenceBar.tsx          # NEW — awareness avatars
            └── file-tree/
                └── FileTree.tsx             # NEW — Y.Array CRUD sidebar
```

### Structure Rationale

- **`auth.ts` at web root:** Auth.js v5 convention — all auth primitives (`auth`, `handlers`, `signIn`, `signOut`) exported from one file, consumed by middleware, server components, and API routes without duplicating config.
- **`ws-token` API route:** Auth.js stores sessions as encrypted JWE cookies that Hocuspocus cannot decode. A dedicated server-side endpoint mints a plain HS256 JWT from the verified session, giving Hocuspocus a token it can verify without knowing Auth.js internals.
- **`components/editor/` as isolated subtree:** Every component in this folder is `"use client"` and loaded with `ssr: false`. Keeping them isolated prevents accidental import of these components in Server Components, which would break SSR.
- **`components/file-tree/` separate from `editor/`:** The file tree operates on `YDOC_KEYS.FILE_TREE` (Y.Array), while Monaco binds to `YDOC_KEYS.FILES` (Y.Map<Y.Text>). Separate component subtrees reflect separate Y.Doc concerns and make it easier for Dev 3 to add an AI panel without touching editor layout.

---

## Architectural Patterns

### Pattern 1: WS Token Bridge (Auth.js → Hocuspocus)

**What:** Auth.js v5 stores the session as an encrypted JWE cookie (not a raw JWT). Hocuspocus `onAuthenticate` receives a `token` string and must verify it. A Next.js Route Handler (`/api/auth/ws-token`) reads the Auth.js session server-side via `auth()`, then mints a short-lived HS256 JWT signed with `AUTH_SECRET` using `jose`. The client fetches this token before opening the WebSocket connection.

**When to use:** Any time a non-Next.js WebSocket backend needs to verify user identity established by Auth.js.

**Trade-offs:** One extra HTTP round-trip before WebSocket opens (typically 50–100ms). Token is short-lived (10 min) — must refresh on reconnect. The Hocuspocus server only needs to know `AUTH_SECRET`, not Auth.js internals.

**Example:**
```typescript
// apps/web/src/app/api/auth/ws-token/route.ts
import { auth } from "@/auth"
import { SignJWT } from "jose"
import { NextResponse } from "next/server"

export async function GET() {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const token = await new SignJWT({
    sub: session.user.id,
    name: session.user.name,
    color: session.user.color ?? "#6366f1",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("10m")
    .sign(new TextEncoder().encode(process.env.AUTH_SECRET!))

  return NextResponse.json({ token })
}
```

```typescript
// apps/web/src/components/editor/CollaborativeEditor.tsx — "use client"
const { token } = await fetch("/api/auth/ws-token").then(r => r.json())
const provider = new HocuspocusProvider({
  url: `ws://localhost:${PORTS.HOCUSPOCUS}`,
  name: projectId,
  document: ydoc,
  token,
})
```

```typescript
// apps/server/src/hocuspocus.ts — onAuthenticate
import { jwtVerify } from "jose"

async onAuthenticate(data) {
  const { payload } = await jwtVerify(
    data.token,
    new TextEncoder().encode(process.env.AUTH_SECRET!)
  )
  return { user: { id: payload.sub, name: payload.name, color: payload.color } }
}
```

### Pattern 2: Y.Doc Seeding in onLoadDocument

**What:** When Hocuspocus loads a document for the first time (nothing stored in SQLite), `onLoadDocument` must seed the Y.Doc with the default structure defined by `YDOC_KEYS`. Without seeding, `files` Y.Map and `fileTree` Y.Array do not exist as typed structures, causing the MonacoBinding and FileTree components to fail silently.

**When to use:** First connection to any project document. The SQLite extension populates `data.document` automatically when a stored state exists; seeding only runs when the doc is new.

**Trade-offs:** Seed logic lives on the server, not the client. Both sides must agree on the default structure — use `YDOC_KEYS` from `@itecify/shared` as the single source of truth.

**Example:**
```typescript
// apps/server/src/hocuspocus.ts — onLoadDocument
import * as Y from "yjs"
import { YDOC_KEYS } from "@itecify/shared"

async onLoadDocument(data) {
  // SQLite extension already populated data.document if stored state exists.
  // Check if this is a brand-new document and seed if so.
  const metadata = data.document.getMap(YDOC_KEYS.METADATA)
  if (!metadata.has("createdAt")) {
    data.document.transact(() => {
      metadata.set("createdAt", Date.now())
      metadata.set("projectId", data.documentName)
      // files and fileTree start empty — UI handles the empty state
      data.document.getMap(YDOC_KEYS.FILES)           // ensure key exists
      data.document.getArray(YDOC_KEYS.FILE_TREE)     // ensure key exists
    })
  }
  return data.document
}
```

### Pattern 3: MonacoBinding with Awareness

**What:** `y-monaco` `MonacoBinding` takes a `Y.Text` from the `files` Y.Map, a Monaco `ITextModel`, the set of active Monaco editor instances, and `provider.awareness`. The binding handles bidirectional sync between the Monaco model and the Y.Text, and renders remote cursors as Monaco decorations when awareness is provided.

**When to use:** Each time a file tab is opened or switched. A new binding is created per (file, editor) pair. The old binding must be destroyed before creating a new one.

**Trade-offs:** Binding lifecycle must be managed carefully with React's `useEffect` cleanup. Monaco itself must be loaded with `dynamic(..., { ssr: false })` — it references `window` and Web Workers which do not exist in Node.js.

**Example:**
```typescript
// apps/web/src/components/editor/MonacoPane.tsx — "use client"
import { MonacoBinding } from "y-monaco"
import { YDOC_KEYS } from "@itecify/shared"
import * as Y from "yjs"

useEffect(() => {
  if (!editor || !ydoc || !awareness || !activeFile) return

  const filesMap = ydoc.getMap<Y.Text>(YDOC_KEYS.FILES)
  if (!filesMap.has(activeFile)) {
    ydoc.transact(() => filesMap.set(activeFile, new Y.Text()))
  }
  const yText = filesMap.get(activeFile)!

  const model = monaco.editor.createModel(yText.toString(), detectLanguage(activeFile))
  editor.setModel(model)

  const binding = new MonacoBinding(yText, model, new Set([editor]), awareness)

  return () => {
    binding.destroy()
    model.dispose()
  }
}, [editor, ydoc, awareness, activeFile])
```

### Pattern 4: Awareness for Presence and Cursors

**What:** Hocuspocus's HocuspocusProvider bundles the y-protocols Awareness instance. Setting `awareness.setLocalStateField("user", { name, color })` broadcasts that data to all connected peers. `MonacoBinding` reads the same awareness instance to render remote cursor decorations. `PresenceBar` subscribes to `awarenessUpdate` to render the list of connected user avatars.

**When to use:** Immediately after the HocuspocusProvider connects, set the current user's awareness field. The same provider instance is passed as a prop to both `MonacoPane` and `PresenceBar`.

**Example:**
```typescript
// apps/web/src/components/editor/CollaborativeEditor.tsx — "use client"
provider.on("connect", () => {
  provider.setAwarenessField("user", {
    name: session.user.name,
    color: session.user.color ?? "#6366f1",
  })
})

// Pass to children:
<PresenceBar awareness={provider.awareness} />
<MonacoPane ydoc={ydoc} awareness={provider.awareness} activeFile={activeFile} />
```

```typescript
// apps/web/src/components/editor/PresenceBar.tsx — "use client"
useEffect(() => {
  const handler = () => {
    const states = Array.from(provider.awareness.getStates().values())
    setUsers(states.map(s => s.user).filter(Boolean))
  }
  provider.awareness.on("update", handler)
  return () => provider.awareness.off("update", handler)
}, [provider.awareness])
```

### Pattern 5: File Tree via Y.Array Transactions

**What:** The file tree is a flat `Y.Array<FileNode>` keyed by `YDOC_KEYS.FILE_TREE`. Hierarchy is expressed via `parentId` on each `FileNode`. All multi-step CRUD operations (create file + add to tree, rename + update path) must be wrapped in a single `ydoc.transact()` call to guarantee atomic delivery to peers.

**When to use:** Every file/folder create, rename, delete, or move operation.

**Trade-offs:** Iteration is O(n) for lookup by id. Acceptable at project file-tree scale (< 200 nodes typically). If scale becomes a concern, migrate to `Y.Map<FileNode>` keyed by id — but that is a contracts change requiring all three devs to update.

**Example:**
```typescript
// apps/web/src/components/file-tree/FileTree.tsx — "use client"
import { YDOC_KEYS } from "@itecify/shared"
import type { FileNode } from "@itecify/shared"

function addFile(ydoc: Y.Doc, name: string, parentId: string | null) {
  ydoc.transact(() => {
    const fileTree = ydoc.getArray<FileNode>(YDOC_KEYS.FILE_TREE)
    fileTree.push([{
      id: crypto.randomUUID(),
      name,
      type: "file",
      parentId,
      path: buildPath(ydoc, parentId, name),
    }])
  })
}
```

---

## Data Flow

### Auth + WebSocket Connection Flow

```
User navigates to /editor/[id]
    ↓
middleware.ts: auth() → no session? → redirect /login
    ↓ (authenticated)
Server Component (editor/[id]/page.tsx): renders layout, passes user to CollaborativeEditor
    ↓
CollaborativeEditor mounts (client)
    ↓
GET /api/auth/ws-token → auth() verifies session → signs HS256 JWT → { token }
    ↓
new HocuspocusProvider({ url: ws://localhost:3001, name: projectId, document: ydoc, token })
    ↓
Hocuspocus onAuthenticate: jwtVerify(token, AUTH_SECRET) → { user }
    ↓
Hocuspocus onLoadDocument: SQLite fetch OR seed → return Y.Doc
    ↓
Y.js sync handshake (SyncStep1 + SyncStep2) — Y.Doc consistent with server
    ↓
provider.setAwarenessField("user", { name, color })
    ↓
MonacoBinding(yText, model, editors, awareness) — editor ready
    ↓
PresenceBar renders connected users from awareness.getStates()
```

### Collaborative Edit Flow

```
User types in Monaco
    ↓
MonacoBinding → Y.Text mutation (local CRDT)
    ↓
HocuspocusProvider encodes Y.js update (binary) → WS :3001
    ↓
Hocuspocus broadcasts binary update to all other connected clients
    ↓
Peer clients: Y.Text updated → MonacoBinding rerenders Monaco model
    ↓
Hocuspocus onChange (debounced ~2s) → SQLite store
```

### File Tree CRUD Flow

```
User clicks "New File" in FileTree sidebar
    ↓
ydoc.transact(() => fileTree.push([newFileNode]))
    ↓
Y.Array update propagated via HocuspocusProvider to all peers
    ↓
All peers: Y.Array observeDeep fires → React state update → tree rerenders
    ↓
Hocuspocus onChange → document (including updated fileTree) saved to SQLite
```

### Cursor Awareness Flow

```
User moves cursor in Monaco
    ↓
MonacoBinding updates awareness state: { cursor: { index, length } }
    ↓
HocuspocusProvider sends awareness update (y-protocols type 1 frame) → :3001
    ↓
Hocuspocus broadcasts awareness to all other connected clients
    ↓
Other clients' MonacoBinding renders remote cursor decorations
    ↓
PresenceBar updates connected user list (same awarenessUpdate event)
```

---

## Integration Points: New vs Modified

### What Is New (created from scratch)

| File | Notes |
|------|-------|
| `apps/web/src/auth.ts` | Auth.js v5 root config |
| `apps/web/src/middleware.ts` | Route guard |
| `apps/web/src/app/api/auth/[...nextauth]/route.ts` | OAuth callback |
| `apps/web/src/app/api/auth/ws-token/route.ts` | WS token bridge |
| `apps/web/src/app/(auth)/login/page.tsx` | Login page |
| `apps/web/src/app/(dashboard)/dashboard/page.tsx` | Project dashboard |
| `apps/web/src/components/editor/CollaborativeEditor.tsx` | Provider + Y.Doc glue |
| `apps/web/src/components/editor/MonacoPane.tsx` | Monaco + binding |
| `apps/web/src/components/editor/PresenceBar.tsx` | Awareness avatars |
| `apps/web/src/components/file-tree/FileTree.tsx` | Y.Array CRUD |

### What Is Replaced (stub → real implementation)

| File | What Changes |
|------|--------------|
| `apps/server/src/hocuspocus.ts` | Replace bare HTTP server with full `@hocuspocus/server` Server config |
| `apps/web/src/app/editor/[id]/page.tsx` | Replace placeholder div with real editor layout using CollaborativeEditor |

### What Is Extended (existing, modified)

| File | What Changes |
|------|--------------|
| `apps/server/prisma/schema.prisma` | Add `Account` model required by Auth.js Prisma adapter for OAuth |
| `apps/web/package.json` | Add `next-auth`, `@auth/prisma-adapter`, `@hocuspocus/provider`, `y-monaco`, `@monaco-editor/react`, `yjs`, `jose` |
| `apps/server/package.json` | Add `@hocuspocus/server`, `@hocuspocus/extension-sqlite`, `jose`, `yjs` |

### What Is Unchanged

| Component | Reason |
|-----------|--------|
| `apps/server/src/express.ts` | Dev 2 scope — not touched this milestone |
| `packages/shared/src/*` | Contracts are locked; consumed as-is by this milestone |
| `docker-compose.yml` | PostgreSQL service unchanged; may add `db.sqlite` volume mount |

---

## Anti-Patterns

### Anti-Pattern 1: Mixing Protocols on Port 3001

**What people do:** Add an Express HTTP handler or Socket.io listener on the same HTTP server that Hocuspocus uses.

**Why it's wrong:** Hocuspocus uses binary Y.js WebSocket frames (y-protocols sync/awareness types). Socket.io intercepts the HTTP upgrade event and wraps connections with Engine.IO framing. When a HocuspocusProvider connects, Socket.io's upgrade handler fires first and corrupts the connection. The two protocols are binary-incompatible — there is no transparent mux layer.

**Do this instead:** Port 3001 is exclusively Hocuspocus. All other server events go to port 3002. This is a hard architectural constraint, not a preference.

### Anti-Pattern 2: Rendering Monaco Server-Side

**What people do:** Import `@monaco-editor/react` directly in a Server Component, or forget `{ ssr: false }` in the dynamic import.

**Why it's wrong:** Monaco references `window`, `navigator`, and Web Worker APIs which do not exist in Node.js. The Next.js build will fail or produce `ReferenceError: window is not defined` at runtime.

**Do this instead:**
```typescript
const MonacoPane = dynamic(
  () => import("@/components/editor/MonacoPane"),
  { ssr: false }
)
```
Every component that imports `y-monaco`, `@monaco-editor/react`, or `@hocuspocus/provider` must be a `"use client"` component loaded with `dynamic + ssr: false`.

### Anti-Pattern 3: Passing Auth.js Internal JWE to Hocuspocus

**What people do:** Try to read the Auth.js `session-token` cookie value directly and pass it as the Hocuspocus `token` parameter.

**Why it's wrong:** Auth.js v5 session tokens are JWE (JSON Web Encryption) — encrypted with a key only Auth.js knows. Hocuspocus cannot decode them with `jwtVerify` — it will receive a decryption error. Even if the encryption were bypassed, the JWE payload shape is Auth.js-internal and subject to change.

**Do this instead:** Use the WS Token Bridge pattern. The `/api/auth/ws-token` route reads the session server-side via `auth()`, then mints a fresh HS256 JWT with `jose`. Both Next.js (issuer) and Hocuspocus (verifier) share only `AUTH_SECRET` — no Auth.js internals cross the boundary.

### Anti-Pattern 4: Mutating Y.Doc Outside Transactions for Multi-Step Operations

**What people do:** Call `fileTree.push([newNode])` and then `filesMap.set(filename, new Y.Text())` in separate statements without `ydoc.transact()`.

**Why it's wrong:** Peers receive two separate binary updates. If the connection drops between them, the document ends up in a partial state — a file node in the tree with no corresponding Y.Text, or a Y.Text with no file tree entry. CRDT convergence guarantees eventual consistency within a transaction, not across separate updates.

**Do this instead:** Wrap all related Y.Doc mutations in a single `ydoc.transact(() => { ... })`. The entire transaction is sent as one atomic update to all peers.

### Anti-Pattern 5: Creating MonacoBinding Without Cleanup

**What people do:** Create a new `MonacoBinding` on each file switch without calling `.destroy()` on the previous binding.

**Why it's wrong:** The old binding continues listening to Y.Text changes and pushes updates to the disposed Monaco model. This causes memory leaks, phantom cursor positions, and stale event listeners that are difficult to debug.

**Do this instead:** Always return a cleanup function from the `useEffect` that calls `binding.destroy()` and `model.dispose()` before creating a new binding.

---

## Build Order

Dependencies drive this order. Each step unblocks the next.

```
Step 1 — Auth.js v5 foundation
  auth.ts, middleware.ts, [...nextauth] route, Prisma Account model migration
  → All downstream components need a verifiable session

Step 2 — WS Token Bridge
  /api/auth/ws-token route
  → Hocuspocus auth depends on this endpoint existing

Step 3 — Full Hocuspocus server
  Replace apps/server/src/hocuspocus.ts stub
  → Editor client cannot connect until server is running with auth + SQLite

Step 4 — CollaborativeEditor scaffold
  HocuspocusProvider wiring, Y.Doc init, awareness setup
  → MonacoPane and FileTree depend on a connected provider

Step 5 — MonacoPane + MonacoBinding
  Monaco dynamic import, y-monaco binding to files Y.Map, file tabs
  → Depends on Step 4 (needs ydoc + awareness)

Step 6 — FileTree sidebar
  Y.Array CRUD on fileTree using YDOC_KEYS
  → Depends on Step 4 (needs ydoc)

Step 7 — PresenceBar
  Awareness state rendering, avatar list
  → Depends on Step 4 (needs provider.awareness)

Step 8 — Dashboard + protected routes (parallel track, starts after Step 1)
  Login page, dashboard page, project listing, create project
  → Depends on Step 1 only; runs in parallel with Steps 4–7
```

---

## Scaling Considerations

| Scale | Architecture Adjustments |
|-------|--------------------------|
| 0–50 concurrent sessions | SQLite + single Hocuspocus process is sufficient |
| 50–500 concurrent sessions | Switch to `@hocuspocus/extension-database` backed by PostgreSQL; add Redis for awareness broadcast if multi-process |
| 500+ concurrent sessions | Hocuspocus cluster with Redis extension; consider Tiptap Cloud as hosted Hocuspocus alternative |

### Scaling Priorities

1. **First bottleneck — SQLite write contention:** Under high concurrent edits, `onChange` fires frequently. Fix: add 2–5 second debounce to `onChange` (standard practice; Hocuspocus docs recommend this). Switch to PostgreSQL extension for multi-process scenarios.
2. **Second bottleneck — Single Hocuspocus process memory:** Large number of open documents held in memory simultaneously. Fix: document eviction + reload pattern, or Redis-backed store.

---

## External Service Integration

| Service | Integration Pattern | Notes |
|---------|---------------------|-------|
| GitHub OAuth | Auth.js v5 `GithubProvider` in `auth.ts`; OAuth callback at `[...nextauth]` route | Requires `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET` env vars; callback URL must be registered on GitHub App |
| PostgreSQL | Prisma via `@auth/prisma-adapter` for User/Account/Session tables | Auth.js requires an `Account` model for OAuth token storage — add this to existing Prisma schema |
| SQLite | `@hocuspocus/extension-sqlite` — `database: "db.sqlite"` path in `apps/server/` | Y.Doc binary state only — not user data; file should be gitignored |

---

## Sources

- [Hocuspocus Authentication Guide](https://tiptap.dev/docs/hocuspocus/guides/authentication) — onAuthenticate hook, token flow, readOnly mode (HIGH confidence)
- [Hocuspocus Server Hooks Reference](https://tiptap.dev/docs/hocuspocus/server/hooks) — all hook signatures and payloads verified (HIGH confidence)
- [Hocuspocus SQLite Extension](https://tiptap.dev/docs/hocuspocus/server/extensions/sqlite) — configuration options, default schema (HIGH confidence)
- [Hocuspocus Awareness Guide](https://tiptap.dev/docs/hocuspocus/guides/awareness) — setAwarenessField API, awarenessUpdate event (HIGH confidence)
- [y-monaco GitHub](https://github.com/yjs/y-monaco) — MonacoBinding constructor signature, awareness integration (HIGH confidence)
- [Auth.js v5 Migration Guide](https://authjs.dev/getting-started/migrating-to-v5) — auth() function, session strategy, middleware pattern (HIGH confidence)
- [Auth.js Third-Party Backend Integration](https://authjs.dev/guides/integrating-third-party-backends) — jwt callback, session.accessToken pattern (HIGH confidence)
- [Auth.js Prisma Adapter](https://authjs.dev/getting-started/adapters/prisma) — @auth/prisma-adapter, Account model requirement (HIGH confidence)
- [Monaco Editor Next.js SSR pattern](https://dev.to/swyx/how-to-add-monaco-editor-to-a-next-js-app-ha3) — dynamic import ssr:false requirement (MEDIUM confidence — older article, but confirmed by multiple current sources)

---
*Architecture research for: Hocuspocus + Monaco + Auth.js v5 integration into existing two-port monorepo*
*Researched: 2026-03-28*
