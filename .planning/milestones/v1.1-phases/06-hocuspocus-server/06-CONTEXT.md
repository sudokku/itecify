# Phase 6: Hocuspocus Server - Context

**Gathered:** 2026-03-29
**Status:** Ready for planning

<domain>
## Phase Boundary

Production Hocuspocus server on port 3001 with JWT authentication, SQLite persistence, and Y.Doc seeding. The server authenticates WebSocket connections using the HS256 JWT issued by the Phase 5 WS token bridge, persists Y.Doc state to SQLite so sessions survive restarts, and seeds every new room with the canonical Y.Doc structure.

**Not in scope:** Monaco editor integration (Phase 7), file CRUD UI (Phase 7), project creation flow (Phase 8), Express/Socket.io server on port 3002 (Dev 2 scope).

</domain>

<decisions>
## Implementation Decisions

### JWT Auth & Room Access
- Hard reject with WebSocket close code 4401 on invalid or expired JWT — client must fetch a new token and reconnect
- Open room access — any authenticated user with a valid JWT can join any room by knowing the room ID (matches PROJ-05 share-via-URL requirement)
- No room-level authorization checks in this phase — can be added later without structural changes
- Extract user identity from JWT `sub` claim only — no DB lookup on connect, no name/avatar enrichment (Phase 7 handles presence display)
- Console log all auth events: successful connections (userId, roomId) and rejections (reason, roomId) to stdout

### SQLite Persistence
- Single SQLite database file at `apps/server/data/hocuspocus.db` — one file for all rooms, keyed by room name
- `apps/server/data/` directory is gitignored
- Auto-create the data directory on server startup if it doesn't exist — zero manual setup for new developers
- Debounced flush (2-5 seconds of inactivity) — balance durability with write performance, use Hocuspocus defaults
- WAL mode should be enabled for concurrent read/write performance (validate against Hocuspocus v3 source during research — noted blocker in STATE.md)

### Y.Doc Seeding
- Seed in `onLoadDocument` hook — runs once when the document is first loaded from storage, before any client connects
- Initialize the 4 canonical keys as empty structures: `files` (Y.Map), `fileTree` (Y.Array), `ai-suggestions` (Y.Map), `metadata` (Y.Map)
- No starter file — empty structures only. Phase 7 (file CRUD) and Phase 8 (project creation) handle creating first files
- Metadata map seeded with `createdAt` timestamp only — other fields populated by clients or later phases
- Import `YDOC_KEYS` from `@itecify/shared` for key names — single source of truth

### Connection Lifecycle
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

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Hocuspocus Server Requirements
- `.planning/REQUIREMENTS.md` — SRV-01, COLLAB-02, COLLAB-03, COLLAB-04, COLLAB-05, COLLAB-07: exact acceptance criteria for Hocuspocus, sync, persistence, and Y.Doc structure
- `.planning/ROADMAP.md` §Phase 6 — 4 success criteria that must all pass

### Project Architecture
- `.planning/PROJECT.md` — Two-port architecture (3001 = Hocuspocus only), SQLite decision rationale, Y.Doc structure
- `CLAUDE.md` — Port assignments, Y.Doc keys, sandbox limits

### Shared Contracts
- `packages/shared/src/yjs-schema.ts` — `YDOC_KEYS`, `FileNode`, `AISuggestion` interfaces defining the Y.Doc structure to seed
- `packages/shared/src/constants.ts` — `PORTS.HOCUSPOCUS` (3001)

### Auth Integration (Phase 5 Output)
- `apps/web/src/app/api/auth/ws-token/route.ts` — WS token endpoint: HS256, sub+exp claims, 5-min TTL, signed with AUTH_SECRET
- `.planning/phases/05-auth-foundation-and-ws-token-bridge/05-CONTEXT.md` — WS token lifetime, renewal strategy, minimal claims decisions

### Existing Server Stub
- `apps/server/src/hocuspocus.ts` — Current stub (plain HTTP server on port 3001), to be replaced with real Hocuspocus
- `apps/server/package.json` — Current dependencies, needs @hocuspocus/* packages added

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `packages/shared/src/yjs-schema.ts`: YDOC_KEYS constant and FileNode/AISuggestion interfaces — use for Y.Doc seeding key names
- `packages/shared/src/constants.ts`: PORTS.HOCUSPOCUS (3001) — use for server port configuration
- `apps/web/src/app/api/auth/ws-token/route.ts`: JWT minting with jose library — same AUTH_SECRET and HS256 algorithm for verification

### Established Patterns
- Thin stub pattern: `apps/server/src/hocuspocus.ts` is a plain HTTP server stub — replace entirely with Hocuspocus instance
- `tsx watch` for dev: `dev:hocuspocus` script uses tsx watch for hot reload
- npm workspaces: `@itecify/shared` importable from server via workspace dependency
- Prisma v7 with `@prisma/adapter-pg`: already in server dependencies (not needed for SQLite persistence, but relevant context)

### Integration Points
- `apps/server/src/hocuspocus.ts` — Replace stub with real Hocuspocus server
- `apps/server/package.json` — Add @hocuspocus/server, @hocuspocus/extension-sqlite (or equivalent), jose (for JWT verification)
- `.env.example` — AUTH_SECRET already documented, may need HOCUSPOCUS_DB_PATH if configurable
- `.gitignore` — Add `apps/server/data/` pattern
- `docker-compose.yml` — No changes needed (SQLite is file-based, no new service)

</code_context>

<specifics>
## Specific Ideas

No specific requirements — open to standard approaches. All decisions follow recommended patterns for Hocuspocus with Y.js and SQLite persistence.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 06-hocuspocus-server*
*Context gathered: 2026-03-29*
