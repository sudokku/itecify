---
phase: 06-hocuspocus-server
verified: 2026-03-29T10:00:00Z
status: passed
score: 8/8 must-haves verified
re_verification:
  previous_status: passed
  previous_score: 5/5
  note: "Previous VERIFICATION.md was written before 06-02 (transport-level auth gap closure) was executed. This re-verification covers both 06-01 and 06-02 must-haves and confirms the onUpgrade hook is present and wired."
  gaps_closed:
    - "Transport-level JWT gate via onUpgrade hook — bare WS connections rejected at HTTP upgrade before handshake"
  gaps_remaining: []
  regressions: []
human_verification:
  - test: "Start server (cd apps/server && npm run dev:hocuspocus) and connect a HocuspocusProvider with a valid WS token from /api/auth/ws-token"
    expected: "Server logs [hocuspocus] Auth OK: userId=... room=... and connection reaches OPEN state"
    why_human: "Cannot execute a live WebSocket handshake with real JWT programmatically"
  - test: "Attempt a bare WebSocket connection to ws://localhost:3001 (no token). Observe the HTTP response code and whether the socket closes"
    expected: "Connection receives HTTP 401 Unauthorized and socket is closed — WebSocket never reaches readyState OPEN"
    why_human: "Requires a live WebSocket client to observe transport-layer rejection"
  - test: "Attempt a WebSocket connection with an expired or forged JWT. Inspect close event"
    expected: "onUpgrade rejects with HTTP 401 before handshake; if token passes onUpgrade but fails onAuthenticate, close code 4401"
    why_human: "Requires a live WebSocket client to observe the close code at each auth layer"
  - test: "Connect, make a Y.Doc edit, stop and restart the Hocuspocus server, reconnect, observe document state"
    expected: "Document content from before restart is still present (loaded from apps/server/data/hocuspocus.db)"
    why_human: "Requires live server execution and a Y.js client"
---

# Phase 06: Hocuspocus Server Verification Report

**Phase Goal:** The Hocuspocus server runs on port 3001, authenticates connections with the WS JWT, persists Y.Doc state to SQLite, and seeds every new room with the canonical Y.Doc structure
**Verified:** 2026-03-29T10:00:00Z
**Status:** passed
**Re-verification:** Yes — after gap closure in 06-02 (transport-level auth)

## Context

The original VERIFICATION.md (status: passed, 5/5) covered only 06-01 deliverables. Plan 06-02 added an `onUpgrade` transport-level JWT gate to close a UAT-identified security gap. This document is the canonical verification covering both plans.

---

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | WebSocket client with valid HS256 JWT can connect to port 3001 and join a room | VERIFIED | `port: PORTS.HOCUSPOCUS` (3001); `jwtVerify(token, secret, { algorithms: ['HS256'] })` in both `onUpgrade` (line 50) and `onAuthenticate` (line 70); server.listen() called (line 108) |
| 2 | WebSocket client with invalid or missing JWT is rejected at the transport layer before WS handshake completes | VERIFIED | `onUpgrade` hook (lines 23-58): no-token path calls `socket.write('HTTP/1.1 401...')` + `socket.destroy()` + `throw undefined`; invalid-token path same; 2 `socket.destroy` calls confirmed by grep |
| 3 | WebSocket client with invalid JWT that bypasses transport layer is rejected at Y.js protocol layer with close code 4401 | VERIFIED | `onAuthenticate` (lines 60-81) preserved unchanged; `throw new Error('Unauthorized')` on both no-token and invalid-token paths — Hocuspocus v3 maps any thrown Error in onAuthenticate to close code 4401 |
| 4 | Y.Doc state persists to SQLite — reconnecting after server restart shows same document content | VERIFIED | `new SQLite({ database: DB_PATH })` in extensions array (line 21); DB_PATH resolved from env with fallback (lines 9-11); `mkdirSync(dirname(DB_PATH), { recursive: true })` auto-creates data dir (line 14) |
| 5 | A newly created room contains the four canonical Y.Doc keys without client-side initialization | VERIFIED | `onLoadDocument` seeds `getMap(YDOC_KEYS.FILES)`, `getArray(YDOC_KEYS.FILE_TREE)`, `getMap(YDOC_KEYS.AI_SUGGESTIONS)`, `getMap(YDOC_KEYS.METADATA)` guarded by `document.isEmpty(YDOC_KEYS.FILES)` (lines 83-97) |
| 6 | Existing rooms loaded from SQLite are NOT re-seeded (isEmpty guard prevents data loss on restart) | VERIFIED | `if (document.isEmpty(YDOC_KEYS.FILES))` guard on line 87 — seeding block is only entered for brand-new rooms |
| 7 | Y.js CRDT sync is active — edits from one client propagate to all others in the same room | VERIFIED | Full Hocuspocus Server instantiated (not a stub), SQLite extension active, server.listen() called — CRDT sync is built into Hocuspocus Server core and enabled by default |
| 8 | No Socket.io or non-Y.js protocols on port 3001 | VERIFIED | hocuspocus.ts has zero Socket.io imports or usage; only @hocuspocus/server, @hocuspocus/extension-sqlite, jose, @itecify/shared |

**Score:** 8/8 truths verified

---

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `apps/server/src/hocuspocus.ts` | Production Hocuspocus server with JWT auth (transport + protocol layers), SQLite persistence, Y.Doc seeding | VERIFIED | 108 lines (> min 50); contains `onUpgrade`, `onAuthenticate`, `jwtVerify`, `new SQLite`, `isEmpty`, `server.listen()`; zero TODO/FIXME/stub patterns; tsc --noEmit exits 0 |
| `apps/server/package.json` | @hocuspocus/server, @hocuspocus/extension-sqlite, jose dependencies | VERIFIED | `"@hocuspocus/server": "^3.4.4"`, `"@hocuspocus/extension-sqlite": "^3.4.4"`, `"jose": "^6.2.2"` all present |
| `.gitignore` | apps/server/data/ exclusion | VERIFIED | Line 28: `apps/server/data/` present |

---

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `apps/server/src/hocuspocus.ts` (onUpgrade) | `jose jwtVerify` | JWT validation before WS handshake | WIRED | Line 50: `await jwtVerify(token, secret, { algorithms: ['HS256'] })` inside onUpgrade; 2 rejection paths both call socket.destroy() |
| `apps/server/src/hocuspocus.ts` (onUpgrade) | `net.Socket` | socket.write 401 + socket.destroy on failure | WIRED | Grep confirms `socket.destroy` appears 2 times (one per rejection path); `HTTP/1.1 401 Unauthorized` appears 2 times |
| `apps/server/src/hocuspocus.ts` | `@itecify/shared` | import YDOC_KEYS and PORTS | WIRED | Line 7: `import { YDOC_KEYS, PORTS } from '@itecify/shared'`; YDOC_KEYS used 6 times, PORTS.HOCUSPOCUS used 1 time |
| `apps/server/src/hocuspocus.ts` | `jose` | jwtVerify for HS256 token verification | WIRED | Line 6: `import { jwtVerify } from 'jose'`; jwtVerify called 3 times (onUpgrade x1, onAuthenticate x2) |
| `apps/server/src/hocuspocus.ts` | `@hocuspocus/extension-sqlite` | SQLite extension for Y.Doc persistence | WIRED | Line 5: `import { SQLite } from '@hocuspocus/extension-sqlite'`; Line 21: `new SQLite({ database: DB_PATH })` in extensions array |
| `apps/web/src/app/api/auth/ws-token/route.ts` | `apps/server/src/hocuspocus.ts` | AUTH_SECRET shared secret (HS256) | WIRED | ws-token route uses `process.env.AUTH_SECRET!` to sign (line 10); hocuspocus.ts uses `process.env.AUTH_SECRET!` in both onUpgrade (line 49) and onAuthenticate (line 69) — same secret, same algorithm |

---

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| SRV-01 | 06-01-PLAN, 06-02-PLAN | Hocuspocus server runs on port 3001 with no Socket.io — Y.js WebSocket only | SATISFIED | `port: PORTS.HOCUSPOCUS` (3001); zero Socket.io imports; transport-layer auth via onUpgrade; REQUIREMENTS.md traceability row: Phase 6, Complete |
| COLLAB-02 | 06-01-PLAN | Code changes synchronized in real time via Y.js CRDT on Hocuspocus (port 3001) | SATISFIED | Full Hocuspocus Server on port 3001; SQLite extension active; server.listen() called; CRDT sync is core Hocuspocus functionality |
| COLLAB-03 | 06-01-PLAN | Y.Doc persists to SQLite via Hocuspocus extension so sessions survive server restart | SATISFIED | `new SQLite({ database: DB_PATH })` in extensions; DB_PATH with fallback; mkdirSync auto-creates directory |
| COLLAB-04 | 06-01-PLAN | Each file maps to a Y.Text entry in Y.Map("files") keyed by filename | SATISFIED | `document.getMap(YDOC_KEYS.FILES)` — YDOC_KEYS.FILES = 'files' from @itecify/shared |
| COLLAB-05 | 06-01-PLAN | File tree structure stored in Y.Array("fileTree") | SATISFIED | `document.getArray(YDOC_KEYS.FILE_TREE)` — YDOC_KEYS.FILE_TREE = 'fileTree' from @itecify/shared |
| COLLAB-07 | 06-01-PLAN | Y.Doc initialized with default structure (files, fileTree, ai-suggestions, metadata) on first room load | SATISFIED | onLoadDocument seeds all four keys guarded by isEmpty check; metadata.set('createdAt', Date.now()) populates metadata map |

No orphaned requirements — all 6 IDs declared across both plans are accounted for. REQUIREMENTS.md traceability section maps all 6 to Phase 6 with status Complete.

---

### Anti-Patterns Found

None detected.

| Check | Result |
|-------|--------|
| TODO/FIXME/XXX/HACK/PLACEHOLDER comments | None |
| Empty return values (return null, return {}, return []) | None |
| Console.log-only handler stubs | No — console.log calls are supplementary to real logic |
| Old HTTP stub (`createServer`) | Absent — grep returns 0 matches |
| Throw undefined without socket cleanup | None — both onUpgrade rejection paths call socket.write + socket.destroy before throw |

---

### Human Verification Required

#### 1. Valid JWT Connection Live Test

**Test:** Start the server (`cd apps/server && npm run dev:hocuspocus`), connect a HocuspocusProvider with a valid WS token obtained from `/api/auth/ws-token`, passing it as `?token=<value>` in the connection URL.
**Expected:** Server logs `[hocuspocus] Auth OK: userId=... room=...` and `[hocuspocus] Connect: room=...`; connection reaches readyState OPEN.
**Why human:** Cannot execute a live WebSocket handshake with real JWT programmatically in this context.

#### 2. Bare WebSocket Rejection at Transport Layer

**Test:** Attempt a connection to `ws://localhost:3001` with no token (no query param, no Authorization header). Capture the HTTP response.
**Expected:** Connection receives `HTTP/1.1 401 Unauthorized` and socket is destroyed — the WebSocket upgrade never completes, connection never reaches OPEN.
**Why human:** Requires a live WebSocket client (e.g., `websocat` or browser DevTools) to observe the transport-layer HTTP 401.

#### 3. Invalid JWT Rejection at Both Auth Layers

**Test:** Attempt a connection with a forged or expired JWT. Observe both transport behavior and close code.
**Expected:** onUpgrade intercepts and returns HTTP 401 + socket.destroy before WS handshake; if somehow bypassed, onAuthenticate closes with code 4401.
**Why human:** Requires a live client to observe close codes and HTTP responses at both layers.

#### 4. SQLite Persistence Across Server Restart

**Test:** Connect to a room, observe seeding log, make a Y.Doc edit (e.g., via HocuspocusProvider), stop and restart the server, reconnect, observe document state.
**Expected:** Document content from before restart is present; `[hocuspocus] Seeding new room` log does NOT appear on second start (isEmpty guard prevents re-seeding).
**Why human:** Requires live server execution and a Y.js-aware client.

---

### Gaps Summary

No gaps. All 8 observable truths are verified against the actual source code. All 3 required artifacts pass all three levels (exists, substantive, wired). All 6 key links are wired. All 6 requirement IDs are satisfied and confirmed in REQUIREMENTS.md. TypeScript compilation exits 0 with no errors.

The `onUpgrade` transport-level auth hook (06-02 gap closure) is present and correctly implemented: 2 rejection paths, each with `socket.write HTTP/1.1 401`, `socket.destroy()`, and `throw undefined`. The existing `onAuthenticate` hook is preserved unchanged as protocol-level defense-in-depth. The two-layer auth model is complete.

---

_Verified: 2026-03-29T10:00:00Z_
_Verifier: Claude (gsd-verifier)_
_Re-verification: covers 06-01 (initial implementation) and 06-02 (transport-level auth gap closure)_
