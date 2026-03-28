---
phase: 06-hocuspocus-server
plan: 01
subsystem: api
tags: [hocuspocus, yjs, websocket, sqlite, jwt, jose, crdt, collaboration]

# Dependency graph
requires:
  - phase: 05-auth-foundation-and-ws-token-bridge
    provides: AUTH_SECRET shared secret and HS256 WS token minting via /api/auth/ws-token
provides:
  - Hocuspocus v3 server on port 3001 with JWT auth, SQLite persistence, and Y.Doc seeding
  - onAuthenticate hook rejects invalid/missing tokens with close code 4401
  - SQLite persistence at apps/server/data/hocuspocus.db via @hocuspocus/extension-sqlite
  - Y.Doc seeded with files (Y.Map), fileTree (Y.Array), ai-suggestions (Y.Map), metadata (Y.Map) on first room load
affects: [07-monaco-editor, 08-project-management, ai-peer]

# Tech tracking
tech-stack:
  added:
    - "@hocuspocus/server@3.4.4"
    - "@hocuspocus/extension-sqlite@3.4.4"
    - "jose@6.2.2"
  patterns:
    - "Hocuspocus onAuthenticate throws Error('Unauthorized') to trigger close code 4401 — no manual close code setting"
    - "Y.Doc seeding guarded by document.isEmpty(YDOC_KEYS.FILES) — prevents overwrite of persisted data on restart"
    - "DB_PATH resolved with process.env.HOCUSPOCUS_DB_PATH fallback — zero-config for new developers"

key-files:
  created: []
  modified:
    - "apps/server/src/hocuspocus.ts"
    - "apps/server/package.json"
    - "apps/server/tsconfig.json"
    - ".gitignore"
    - ".env.example"

key-decisions:
  - "Skip SQLite WAL mode: @hocuspocus/extension-sqlite@3.4.4 uses sqlite3 async driver (not better-sqlite3), WAL via PRAGMA is non-trivial and unnecessary at 2-5 users"
  - "tsconfig ignoreDeprecations: '6.0' added to suppress TypeScript 6.x moduleResolution:node deprecation error"
  - "AUTH_SECRET is the sole shared secret between Next.js WS token endpoint and Hocuspocus — no additional WS-specific secret"

patterns-established:
  - "Pattern: Hocuspocus auth gate — throw any Error in onAuthenticate to reject with close code 4401"
  - "Pattern: Y.Doc seeding — isEmpty guard in onLoadDocument protects persisted rooms from re-seeding"
  - "Pattern: Data dir auto-creation — mkdirSync(dirname(DB_PATH), { recursive: true }) before server init"

requirements-completed: [SRV-01, COLLAB-02, COLLAB-03, COLLAB-04, COLLAB-05, COLLAB-07]

# Metrics
duration: 2min
completed: 2026-03-29
---

# Phase 06 Plan 01: Hocuspocus Server Summary

**Production Hocuspocus v3 server on port 3001 with HS256 JWT auth (jose), SQLite Y.Doc persistence, and 4-key Y.Doc seeding replacing the plain HTTP stub**

## Performance

- **Duration:** 2 min
- **Started:** 2026-03-29T07:01:47Z
- **Completed:** 2026-03-29T07:04:11Z
- **Tasks:** 2
- **Files modified:** 5

## Accomplishments

- Installed @hocuspocus/server@3.4.4, @hocuspocus/extension-sqlite@3.4.4, and jose@6.2.2 in apps/server
- Replaced the plain HTTP stub with a full production Hocuspocus server: JWT auth (HS256 via jose), SQLite persistence, Y.Doc seeding
- Server starts on port 3001, shows "Ready." with SQLite extension, compiles cleanly with TypeScript 6.x

## Task Commits

Each task was committed atomically:

1. **Task 1: Install Hocuspocus dependencies and update project config** - `a0c3808` (chore)
2. **Task 2: Replace Hocuspocus stub with production server** - `7a1af65` (feat)

**Plan metadata:** (docs commit — see below)

## Files Created/Modified

- `apps/server/src/hocuspocus.ts` - Production Hocuspocus server: JWT onAuthenticate, SQLite extension, Y.Doc seeding in onLoadDocument
- `apps/server/package.json` - Added @hocuspocus/server, @hocuspocus/extension-sqlite, jose dependencies
- `apps/server/tsconfig.json` - Added ignoreDeprecations:"6.0" for TypeScript 6.x compatibility
- `.gitignore` - Added apps/server/data/ exclusion for SQLite database directory
- `.env.example` - Added HOCUSPOCUS_DB_PATH=apps/server/data/hocuspocus.db

## Decisions Made

- **Skip WAL mode:** @hocuspocus/extension-sqlite@3.4.4 uses the `sqlite3` async driver (not better-sqlite3). WAL enablement via PRAGMA is non-trivial with the async driver and unnecessary at 2-5 concurrent users. Deferred to a future phase or v4 upgrade.
- **ignoreDeprecations:"6.0"** added to apps/server/tsconfig.json — TypeScript 6.x treats `moduleResolution:node` as a hard error by default; this flag silences it while keeping the existing CommonJS module configuration intact.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Fixed TypeScript 6.x moduleResolution deprecation error**
- **Found during:** Task 2 (TypeScript compilation verification)
- **Issue:** TypeScript 6.0.2 treats `"moduleResolution": "node"` as a fatal error (TS5107), blocking the plan's `npx tsc --noEmit` exit-0 acceptance criterion
- **Fix:** Added `"ignoreDeprecations": "6.0"` to apps/server/tsconfig.json compilerOptions
- **Files modified:** apps/server/tsconfig.json
- **Verification:** `npx tsc --noEmit -p apps/server/tsconfig.json` exits 0
- **Committed in:** 7a1af65 (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (1 blocking)
**Impact on plan:** Required for compilation verification to pass. No scope creep.

## Issues Encountered

- SQLite database file is not created until first client connection (lazy init by sqlite3 driver). Server startup does create the `apps/server/data/` directory. This is expected behavior and aligns with the plan's verification note.

## User Setup Required

None - no external service configuration required beyond `.env` (copy from `.env.example`).

## Next Phase Readiness

- Hocuspocus server is ready as the real-time collaboration backbone for Phase 7 (Monaco editor integration)
- HocuspocusProvider in the frontend must send a WS token (from /api/auth/ws-token) as the `token` option — any client without a valid token will be rejected with close code 4401
- SQLite database auto-created on first client connection; no manual DB setup needed

---
*Phase: 06-hocuspocus-server*
*Completed: 2026-03-29*
