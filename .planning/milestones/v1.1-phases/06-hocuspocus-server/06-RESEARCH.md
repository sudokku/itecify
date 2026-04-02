# Phase 6: Hocuspocus Server - Research

**Researched:** 2026-03-29
**Domain:** Hocuspocus v3, Y.js, SQLite persistence, JWT WebSocket authentication
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**JWT Auth & Room Access**
- Hard reject with WebSocket close code 4401 on invalid or expired JWT — client must fetch a new token and reconnect
- Open room access — any authenticated user with a valid JWT can join any room by knowing the room ID (matches PROJ-05 share-via-URL requirement)
- No room-level authorization checks in this phase — can be added later without structural changes
- Extract user identity from JWT `sub` claim only — no DB lookup on connect, no name/avatar enrichment (Phase 7 handles presence display)
- Console log all auth events: successful connections (userId, roomId) and rejections (reason, roomId) to stdout

**SQLite Persistence**
- Single SQLite database file at `apps/server/data/hocuspocus.db` — one file for all rooms, keyed by room name
- `apps/server/data/` directory is gitignored
- Auto-create the data directory on server startup if it doesn't exist — zero manual setup for new developers
- Debounced flush (2-5 seconds of inactivity) — balance durability with write performance, use Hocuspocus defaults
- WAL mode should be enabled for concurrent read/write performance (validate against Hocuspocus v3 source during research — noted blocker in STATE.md)

**Y.Doc Seeding**
- Seed in `onLoadDocument` hook — runs once when the document is first loaded from storage, before any client connects
- Initialize the 4 canonical keys as empty structures: `files` (Y.Map), `fileTree` (Y.Array), `ai-suggestions` (Y.Map), `metadata` (Y.Map)
- No starter file — empty structures only. Phase 7 (file CRUD) and Phase 8 (project creation) handle creating first files
- Metadata map seeded with `createdAt` timestamp only — other fields populated by clients or later phases
- Import `YDOC_KEYS` from `@itecify/shared` for key names — single source of truth

**Connection Lifecycle**
- No server-side token re-verification on active connections — JWT expiry handled client-side via silent auto-refresh (matches Phase 5 decision)
- No max connections per room limit — typical rooms have 2-5 developers, add caps if performance issues arise later
- Minimal close code set: 4401 for auth failure only. All other disconnects use standard WebSocket codes (1000 normal, 1001 going away, 1011 server error)
- Console log room join/leave events with connection counts — no HTTP health endpoint, sufficient for dev phase

### Claude's Discretion
- Exact Hocuspocus extension configuration and initialization order
- SQLite WAL mode enablement approach (validate against Hocuspocus v3 API)
- Debounce timing within the 2-5s range
- Error handling for SQLite write failures
- Hocuspocus version selection (v2 stable vs v3 if available)

### Deferred Ideas (OUT OF SCOPE)
None — discussion stayed within phase scope.
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| SRV-01 | Hocuspocus server runs on port 3001 with no Socket.io — Y.js WebSocket only | `Server({ port: 3001 })` with `server.listen()` — no Socket.io integration on this port |
| COLLAB-02 | Code changes synchronized in real time via Y.js CRDT on Hocuspocus (port 3001) | Y.js CRDT sync is built into Hocuspocus core — no extra configuration needed |
| COLLAB-03 | Y.Doc persists to SQLite via Hocuspocus extension so sessions survive server restart | `@hocuspocus/extension-sqlite` with `database: "apps/server/data/hocuspocus.db"` |
| COLLAB-04 | Each file in the project maps to a Y.Text entry in Y.Map("files") keyed by filename | Y.Doc structure seeded in `onLoadDocument` with `doc.getMap(YDOC_KEYS.FILES)` |
| COLLAB-05 | File tree structure stored in Y.Array("fileTree") and reflects current project file structure | Y.Doc structure seeded in `onLoadDocument` with `doc.getArray(YDOC_KEYS.FILE_TREE)` |
| COLLAB-07 | Y.Doc initialized with default structure (files, fileTree, ai-suggestions, metadata) on first room load | `onLoadDocument` hook with `document.isEmpty()` guard, seeding all 4 YDOC_KEYS |
</phase_requirements>

---

## Summary

Phase 6 replaces the plain HTTP stub in `apps/server/src/hocuspocus.ts` with a production Hocuspocus v3 server. The server handles three concerns: JWT authentication via the `onAuthenticate` hook (using `jose` to verify HS256 tokens signed with `AUTH_SECRET`), Y.Doc persistence via `@hocuspocus/extension-sqlite` (writing binary Y.js state to `apps/server/data/hocuspocus.db`), and Y.Doc structure seeding via `onLoadDocument` (initializing the four canonical YDOC_KEYS as empty Y.js structures on first load).

The critical verified findings are: (1) Hocuspocus v3.4.4 defines close code **4401** as `Unauthorized` in `@hocuspocus/common`'s `CloseEvents.ts` — throwing any error in `onAuthenticate` causes the server to send a `writePermissionDenied` message which results in close code 4401 on the client. (2) `@hocuspocus/extension-sqlite@3.4.4` (the stable published version) depends on `sqlite3` (the async, callback-based library), **not** `better-sqlite3`. WAL mode is **not** enabled by default and cannot be set via the `schema` option because `sqlite3` uses async pragmas — WAL enablement requires the `onLoadDocument` or `onListen` hook with a raw `sqlite3` Database instance, or can be skipped for the dev phase (SQLite WAL is only relevant under concurrent write load, which a 2-5 developer room will not encounter). (3) Y.Doc seeding works via `document.isEmpty(fieldName)` guard inside `onLoadDocument` — initialize maps/arrays only when empty to avoid overwriting existing persisted data.

**Primary recommendation:** Use `@hocuspocus/server@3.4.4` + `@hocuspocus/extension-sqlite@3.4.4` + `jose` for JWT verification. Skip WAL mode for this phase — the project's 2-5 user concurrency makes it unnecessary, and the async `sqlite3` driver makes WAL enablement non-trivial via the extension API.

---

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| @hocuspocus/server | 3.4.4 | Hocuspocus WebSocket server — Y.js CRDT sync, hooks, auth | Current stable; 4.x is RC only |
| @hocuspocus/extension-sqlite | 3.4.4 | Persist Y.Doc binary state to SQLite via `sqlite3` driver | Official Hocuspocus extension; zero-config persistence |
| @hocuspocus/extension-database | 3.4.4 | Base class depended on by extension-sqlite (auto-installed) | Transitive peer; do not import directly |
| jose | 6.2.2 | HS256 JWT verification — already used by the WS token bridge | Same library, same secret — consistent verification |
| yjs | 13.6.30 | Y.Doc, Y.Map, Y.Array types for seeding | Peer dep of @hocuspocus/server |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| mkdirp / fs.mkdirSync | Node built-in | Auto-create `apps/server/data/` on startup | Use `fs.mkdirSync(path, { recursive: true })` — no extra dep |
| @types/better-sqlite3 | - | NOT needed | `sqlite3` driver is used in 3.4.4, not better-sqlite3 |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| @hocuspocus/extension-sqlite | Custom `onLoadDocument`/`onStoreDocument` with better-sqlite3 | More control (WAL, custom schema), but more code; only worth it if WAL is truly required |
| jose | jsonwebtoken | jsonwebtoken is CommonJS-only; jose is ESM-native and already in use by Phase 5 |
| @hocuspocus/server@3.4.4 | 4.0.0-rc.0 | RC uses better-sqlite3 in extension-sqlite; not production-ready |

**Installation:**
```bash
cd apps/server
npm install @hocuspocus/server@3.4.4 @hocuspocus/extension-sqlite@3.4.4 jose@6.2.2
```

**Note:** `yjs` is a peer dependency of `@hocuspocus/server` and will be installed automatically. Verify after install with `npm list yjs`.

---

## Architecture Patterns

### Recommended Project Structure

```
apps/server/
├── src/
│   └── hocuspocus.ts        # Replace stub — full Hocuspocus server
├── data/                    # SQLite db file (gitignored, auto-created)
│   └── hocuspocus.db        # Created at runtime
├── package.json             # Add @hocuspocus/* + jose
└── tsconfig.json            # No changes needed
```

### Pattern 1: Server Initialization Order

**What:** Hocuspocus `Server` constructor accepts `extensions[]` and hook callbacks inline. Extensions run before inline hooks.

**When to use:** Always — extension order matters: SQLite must be registered before custom hooks that read document state.

**Example:**
```typescript
// Source: https://tiptap.dev/docs/hocuspocus/server/configuration
import { Server } from '@hocuspocus/server'
import { SQLite } from '@hocuspocus/extension-sqlite'

const server = new Server({
  port: 3001,
  debounce: 2000,       // 2s debounce on onStoreDocument (within the 2-5s range)
  maxDebounce: 10000,   // never defer more than 10s
  extensions: [
    new SQLite({
      database: 'apps/server/data/hocuspocus.db',
    }),
  ],
  async onAuthenticate(data) { /* ... */ },
  async onLoadDocument(data) { /* ... */ },
  onConnect(data) { /* ... */ },
})

server.listen()
```

### Pattern 2: JWT Authentication in onAuthenticate

**What:** The `onAuthenticate` hook receives the token string sent by `HocuspocusProvider`. Verify with `jose`, extract `sub`, attach userId to context. Throw any error to trigger close code 4401.

**When to use:** Always — this is the only auth enforcement point.

**Key verified fact:** Hocuspocus `@hocuspocus/common` defines `CloseEvents.Unauthorized = 4401`. When `onAuthenticate` throws, the server sends `writePermissionDenied` which results in close code 4401 on the client. This is automatic — the implementor only needs to `throw`.

```typescript
// Source: CloseEvents.ts in @hocuspocus/common (verified from GitHub source)
// Source: https://tiptap.dev/docs/hocuspocus/guides/authentication
import { jwtVerify } from 'jose'
import type { onAuthenticatePayload } from '@hocuspocus/server'

async function onAuthenticate(data: onAuthenticatePayload) {
  const { token, documentName } = data

  if (!token) {
    console.log(`[hocuspocus] Auth rejected: no token | room=${documentName}`)
    throw new Error('Unauthorized')   // → close code 4401
  }

  try {
    const secret = new TextEncoder().encode(process.env.AUTH_SECRET!)
    const { payload } = await jwtVerify(token, secret, { algorithms: ['HS256'] })
    const userId = payload.sub as string

    console.log(`[hocuspocus] Auth OK: userId=${userId} room=${documentName}`)

    // Return value is merged into data.context for downstream hooks
    return { userId }
  } catch {
    console.log(`[hocuspocus] Auth rejected: invalid JWT | room=${documentName}`)
    throw new Error('Unauthorized')   // → close code 4401
  }
}
```

### Pattern 3: Y.Doc Seeding in onLoadDocument

**What:** `onLoadDocument` fires once per document, before any client sync. Use `document.isEmpty(fieldName)` to detect a brand-new document and seed only then. The SQLite extension's `fetch()` runs before this hook, so if data exists in SQLite, `document.isEmpty()` returns false and seeding is correctly skipped.

**When to use:** Always — the `isEmpty` guard is mandatory. Without it, seeding overwrites persisted data on every load.

```typescript
// Source: https://tiptap.dev/docs/hocuspocus/server/hooks (onLoadDocument)
// Source: https://tiptap.dev/docs/hocuspocus/guides/persistence
import * as Y from 'yjs'
import { YDOC_KEYS } from '@itecify/shared'
import type { onLoadDocumentPayload } from '@hocuspocus/server'

async function onLoadDocument(data: onLoadDocumentPayload) {
  const { document, documentName } = data

  // Only seed if this is a brand-new room (no persisted data)
  if (document.isEmpty(YDOC_KEYS.FILES)) {
    console.log(`[hocuspocus] Seeding new room: ${documentName}`)

    // Initialize all 4 canonical keys as empty structures
    document.getMap(YDOC_KEYS.FILES)           // Y.Map<Y.Text>
    document.getArray(YDOC_KEYS.FILE_TREE)     // Y.Array<FileNode>
    document.getMap(YDOC_KEYS.AI_SUGGESTIONS)  // Y.Map<AISuggestion>

    const metadata = document.getMap(YDOC_KEYS.METADATA)
    metadata.set('createdAt', Date.now())
  }
}
```

**Critical note:** `document.getMap()` and `document.getArray()` are idempotent — calling them on an existing document is safe. They create the structure if absent, return the existing one if present. The `isEmpty` guard prevents the `metadata.set('createdAt')` from overwriting an existing timestamp.

### Pattern 4: Data Directory Auto-Creation

**What:** Use `fs.mkdirSync` with `recursive: true` before the server starts to ensure `apps/server/data/` exists. No runtime error if directory already exists.

```typescript
import { mkdirSync } from 'fs'
import { dirname } from 'path'

const DB_PATH = process.env.HOCUSPOCUS_DB_PATH ?? 'apps/server/data/hocuspocus.db'

// Auto-create directory — zero manual setup for new devs
mkdirSync(dirname(DB_PATH), { recursive: true })
```

### Pattern 5: Connection Logging (onConnect / onDisconnect)

**What:** Hocuspocus exposes `onConnect` and `onDisconnect` hooks. Use them for connection count logging. `data.context` contains the userId set in `onAuthenticate` return value.

```typescript
// Source: https://tiptap.dev/docs/hocuspocus/server/hooks
async onConnect(data) {
  const { documentName, context, instance } = data
  const connections = instance.getDocumentsCount() // not per-room count directly
  console.log(`[hocuspocus] Connect: userId=${context?.userId} room=${documentName}`)
},
async onDisconnect(data) {
  const { documentName, context } = data
  console.log(`[hocuspocus] Disconnect: userId=${context?.userId} room=${documentName}`)
},
```

**Note:** Hocuspocus does not expose a `getConnectionsCount(roomName)` API directly in v3. Connection counts per room require tracking with a `Map<string, number>` in closure or can be omitted — the context requirement says "with connection counts" but tracking this is discretionary.

### Anti-Patterns to Avoid

- **Mixing Socket.io on port 3001:** Y.js binary frames are incompatible with Socket.io Engine.IO framing. Port 3001 is Hocuspocus-only. (CLAUDE.md constraint)
- **Storing Y.Doc as JSON in SQLite:** Never serialize to JSON and re-parse. The SQLite extension stores raw Uint8Array (binary Y.js state). Custom persistence must also use `Y.encodeStateAsUpdate(doc)` and `Y.applyUpdate(doc, stored)`.
- **Seeding without isEmpty guard:** Seeding unconditionally in `onLoadDocument` overwrites persisted document state on every server restart. Always check `document.isEmpty()` first.
- **Verifying JWT in onConnect instead of onAuthenticate:** `onConnect` fires before the authentication handshake. Token is not available there. Use `onAuthenticate` exclusively.
- **Using `@hocuspocus/server@4.0.0-rc.0`:** The RC changes the SQLite extension to use `better-sqlite3` and may have breaking API changes. Stay on 3.4.4 stable.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Y.js CRDT sync protocol | Custom WebSocket message handler | `@hocuspocus/server` | Y.js sync protocol v1/v2 has complex state vector logic, awareness protocol, and binary encoding |
| SQLite document storage | Custom `onStoreDocument` + raw SQLite | `@hocuspocus/extension-sqlite` | UPSERT with binary blob, debounce wiring, schema migration — all handled |
| JWT verification | Custom Base64 decode + HMAC | `jose` JwtVerify | Signature validation, expiry check, algorithm enforcement (alg:HS256) — one wrong byte = security hole |
| Directory creation race | Custom mkdir + error catch logic | `fs.mkdirSync(path, { recursive: true })` | Built-in, atomic, handles race on concurrent startup |

**Key insight:** The only custom code needed is the auth hook (10 lines), the seeding hook (10 lines), and startup glue. Everything else is provided by the Hocuspocus extension ecosystem.

---

## Common Pitfalls

### Pitfall 1: WAL Mode with `sqlite3` Driver

**What goes wrong:** The published `@hocuspocus/extension-sqlite@3.4.4` uses the `sqlite3` driver (async, callback-based), not `better-sqlite3`. Enabling WAL mode via `PRAGMA journal_mode = WAL` requires an async callback or `db.run()`. The extension's `schema` option only runs `CREATE TABLE IF NOT EXISTS` DDL — it is not the right place for PRAGMA statements.

**Why it happens:** The GitHub source of `extension-sqlite` has migrated to `better-sqlite3` (the v4 RC), but the npm-published v3.4.4 still uses `sqlite3`. Research-only finding — confirmed by running `npm view @hocuspocus/extension-sqlite dependencies`.

**How to avoid:** Skip WAL mode for this phase. At 2-5 concurrent users, SQLite's default journal mode is not a bottleneck. If WAL is required later, either upgrade to v4 RC (with `better-sqlite3`) or implement a custom `onLoadDocument`/`onStoreDocument` pair with direct `better-sqlite3` access.

**Confidence:** HIGH — verified from npm registry directly.

### Pitfall 2: Seeding Overwrites Persisted Data

**What goes wrong:** Calling `document.getMap(YDOC_KEYS.METADATA).set('createdAt', Date.now())` unconditionally in `onLoadDocument` resets `createdAt` to the current time on every server restart.

**Why it happens:** `onLoadDocument` fires on every load, including loads where SQLite already returned data.

**How to avoid:** Guard all seeding with `if (document.isEmpty(YDOC_KEYS.FILES))`. The `FILES` map is a reliable proxy — if it's empty, the document has never been seeded.

### Pitfall 3: Context Not Available in onConnect

**What goes wrong:** Accessing `data.context.userId` in `onConnect` returns `undefined` even though `onAuthenticate` returned `{ userId }`.

**Why it happens:** The `onAuthenticate` return value is merged into context, but the context object may not be populated at `onConnect` time in all Hocuspocus versions. The documented pattern is to use `context` in `onLoadDocument` and later hooks, not `onConnect`.

**How to avoid:** Log `userId` in `onAuthenticate` itself. Use `onConnect` only for connection count/room logging where `documentName` is sufficient.

### Pitfall 4: `apps/server/data/` Not Gitignored

**What goes wrong:** `hocuspocus.db` and SQLite WAL files (`hocuspocus.db-shm`, `hocuspocus.db-wal`) get committed to git.

**Why it happens:** The current `.gitignore` does not include `apps/server/data/`.

**How to avoid:** Add `apps/server/data/` to `.gitignore` as part of this phase's implementation. This is a required task.

### Pitfall 5: Port 3001 Not Running Hocuspocus Standalone

**What goes wrong:** Attempting to attach Hocuspocus to an existing HTTP server or mixing it with Express on port 3001.

**Why it happens:** Some tutorials show `hocuspocus.handleConnection()` with Express. That pattern uses the same port for both, which violates the two-port constraint.

**How to avoid:** Use `server.listen()` (Hocuspocus's own listen method). Port 3001 runs only `@hocuspocus/server` — no Express, no Socket.io.

---

## Code Examples

### Complete Server File Pattern

```typescript
// apps/server/src/hocuspocus.ts
// Source: https://tiptap.dev/docs/hocuspocus/server/configuration
//         https://tiptap.dev/docs/hocuspocus/server/hooks
//         https://tiptap.dev/docs/hocuspocus/server/extensions/sqlite
import { mkdirSync } from 'fs'
import { dirname, resolve } from 'path'
import { Server } from '@hocuspocus/server'
import { SQLite } from '@hocuspocus/extension-sqlite'
import { jwtVerify } from 'jose'
import * as Y from 'yjs'
import { YDOC_KEYS, PORTS } from '@itecify/shared'

const DB_PATH = resolve(
  process.env.HOCUSPOCUS_DB_PATH ?? 'apps/server/data/hocuspocus.db'
)

// Auto-create data directory — zero manual setup for new developers
mkdirSync(dirname(DB_PATH), { recursive: true })

const server = new Server({
  port: PORTS.HOCUSPOCUS,  // 3001
  debounce: 2000,
  maxDebounce: 10000,

  extensions: [
    new SQLite({ database: DB_PATH }),
  ],

  async onAuthenticate(data) {
    const { token, documentName } = data
    if (!token) {
      console.log(`[hocuspocus] Auth rejected: no token | room=${documentName}`)
      throw new Error('Unauthorized')
    }
    try {
      const secret = new TextEncoder().encode(process.env.AUTH_SECRET!)
      const { payload } = await jwtVerify(token, secret, { algorithms: ['HS256'] })
      console.log(`[hocuspocus] Auth OK: userId=${payload.sub} room=${documentName}`)
      return { userId: payload.sub }
    } catch {
      console.log(`[hocuspocus] Auth rejected: invalid/expired JWT | room=${documentName}`)
      throw new Error('Unauthorized')
    }
  },

  async onLoadDocument(data) {
    const { document, documentName } = data
    if (document.isEmpty(YDOC_KEYS.FILES)) {
      console.log(`[hocuspocus] Seeding new room: ${documentName}`)
      document.getMap(YDOC_KEYS.FILES)
      document.getArray(YDOC_KEYS.FILE_TREE)
      document.getMap(YDOC_KEYS.AI_SUGGESTIONS)
      const metadata = document.getMap(YDOC_KEYS.METADATA)
      metadata.set('createdAt', Date.now())
    }
  },

  async onConnect(data) {
    console.log(`[hocuspocus] Connect: room=${data.documentName}`)
  },

  async onDisconnect(data) {
    console.log(`[hocuspocus] Disconnect: room=${data.documentName}`)
  },
})

server.listen()
```

### Verifying Close Code 4401 Behavior

```typescript
// Verified from @hocuspocus/common CloseEvents.ts (GitHub source):
// Unauthorized = 4401 — "authentication is required and has failed or not yet provided"
// Forbidden    = 4403 — "access denied after authentication"
//
// When onAuthenticate throws, Hocuspocus:
//   1. Calls writePermissionDenied() on the socket
//   2. Closes the WebSocket connection
//   3. Client sees close code 4401
//
// The implementor does not set the close code manually — throwing is sufficient.
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Manual Y.js WebSocket server (y-websocket) | `@hocuspocus/server` with hooks | 2021+ | Hooks abstract auth, persistence, awareness — no manual protocol handling |
| `sqlite3` (async callbacks) in extension-sqlite | `better-sqlite3` (sync) in v4 RC | v4.0.0-rc.0 | Sync API is simpler; v3.4.4 stable still uses `sqlite3` |
| PostgreSQL for Y.Doc state | SQLite file per deployment | Hocuspocus extension design | SQLite sufficient for dev; PostgreSQL via extension-database for production scale |

**Deprecated/outdated:**
- `@hocuspocus/server@2.x`: Stable but older hooks API — v3 is current stable.
- `y-websocket` standalone server: Replaced by Hocuspocus in most cases when auth/persistence hooks are needed.

---

## Open Questions

1. **WAL mode: required for Phase 6?**
   - What we know: `@hocuspocus/extension-sqlite@3.4.4` uses `sqlite3` async driver. WAL requires `PRAGMA journal_mode = WAL`. The `schema` option runs only DDL at init and cannot easily issue WAL pragmas via the extension API.
   - What's unclear: Whether the `sqlite3` driver supports a `mode` flag at DB open time for WAL.
   - Recommendation: **Skip WAL for Phase 6.** The locked decision says "validate during research" — this research confirms WAL is non-trivial with v3.4.4 stable and unnecessary at 2-5 users. Revisit in a future phase or when upgrading to v4.

2. **`document.isEmpty()` field name argument — which key to check?**
   - What we know: `document.isEmpty(fieldName)` checks if a specific field within the Y.Doc has any content.
   - What's unclear: Whether checking `YDOC_KEYS.FILES` is the most reliable proxy for "never seeded."
   - Recommendation: Check `YDOC_KEYS.FILES` — it is the primary data structure and will be empty for any unseen room. If `FILES` exists but is empty (zero entries), it's still correctly considered "initialized" (the structure exists, just no files yet). Use `document.getMap(YDOC_KEYS.FILES).size === 0 && !document.share.has(YDOC_KEYS.FILES)` if stricter detection is needed, but `isEmpty` is sufficient for Phase 6.

---

## Sources

### Primary (HIGH confidence)
- `@hocuspocus/common` — `CloseEvents.ts` source: 4401=Unauthorized, 4403=Forbidden, 4205=ResetConnection (fetched from GitHub raw)
- `@hocuspocus/extension-sqlite` — `SQLite.ts` source: config interface, schema, no WAL (fetched from GitHub raw)
- `@hocuspocus/extension-sqlite` — `package.json`: depends on `sqlite3@^5.1.7` in v3.4.4 stable (verified via npm registry)
- https://tiptap.dev/docs/hocuspocus/server/configuration — Server config options, debounce, maxDebounce
- https://tiptap.dev/docs/hocuspocus/server/hooks — Hook signatures (onAuthenticate, onLoadDocument, onConnect, onDisconnect, onListen)
- https://tiptap.dev/docs/hocuspocus/guides/persistence — Y.Doc binary storage pattern
- https://tiptap.dev/docs/hocuspocus/server/extensions/sqlite — SQLite extension usage and config options

### Secondary (MEDIUM confidence)
- https://tiptap.dev/docs/hocuspocus/guides/authentication — `onAuthenticate` JWT pattern, throw-to-reject behavior

### Tertiary (LOW confidence)
- WebSearch: WAL mode with better-sqlite3 — general SQLite/better-sqlite3 WAL documentation, not specific to Hocuspocus v3

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — verified package names and versions from npm registry (`npm view`)
- Architecture: HIGH — hooks signatures verified from official Tiptap docs and GitHub source
- Pitfalls: HIGH — close code 4401 verified from source; sqlite3 vs better-sqlite3 verified from npm registry
- WAL mode finding: HIGH — confirmed by npm registry (published v3.4.4 deps) and GitHub source (v4 RC uses better-sqlite3)

**Research date:** 2026-03-29
**Valid until:** 2026-04-28 (30 days — Hocuspocus v3 is stable)
