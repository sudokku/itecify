---
phase: 06-hocuspocus-server
plan: 02
subsystem: auth
tags: [hocuspocus, websocket, jwt, jose, transport-auth, onUpgrade]

# Dependency graph
requires:
  - phase: 06-01
    provides: Hocuspocus server with SQLite persistence and onAuthenticate protocol-layer auth
  - phase: 05-auth-foundation-and-ws-token-bridge
    provides: AUTH_SECRET shared secret and ws-token endpoint for JWT issuance

provides:
  - onUpgrade hook on Hocuspocus Server that validates JWT at HTTP upgrade time (before WS handshake)
  - HTTP 401 rejection with socket.destroy() for unauthenticated bare TCP connections
  - Transport-layer security preventing resource consumption by unauthenticated connections

affects: [07-collab-editor, phase-7-hocuspocus-provider-integration]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "onUpgrade hook for transport-level auth: extract token from ?token= param or Authorization header, reject with HTTP 401 + socket.destroy() + throw undefined before WS handshake"
    - "throw undefined (falsy) to suppress Hocuspocus default handleUpgrade without re-throwing to process level"

key-files:
  created: []
  modified:
    - apps/server/src/hocuspocus.ts

key-decisions:
  - "onUpgrade hook is placed BEFORE onAuthenticate — transport layer rejects bare connections, protocol layer remains as defense-in-depth"
  - "Token extraction: ?token= query param is primary (HocuspocusProvider convention), Authorization Bearer header is secondary (testing convenience)"
  - "throw undefined (not throw new Error) — falsy throw suppresses handleUpgrade without escalating to process-level uncaught exception"
  - "socket.destroy() must be called explicitly — Hocuspocus does NOT auto-destroy socket on hook rejection"

patterns-established:
  - "Transport-level WebSocket auth: onUpgrade + HTTP 401 + socket.destroy() + throw undefined"

requirements-completed: [SRV-01]

# Metrics
duration: 3min
completed: 2026-03-28
---

# Phase 06 Plan 02: Hocuspocus Transport-Level Auth Summary

**onUpgrade hook added to Hocuspocus that rejects unauthenticated TCP connections with HTTP 401 before WebSocket handshake, closing the UAT security gap identified in bare-WS auth test**

## Performance

- **Duration:** ~3 min
- **Started:** 2026-03-28T23:48:01Z
- **Completed:** 2026-03-28T23:51:00Z
- **Tasks:** 1
- **Files modified:** 1

## Accomplishments

- Added onUpgrade hook as first hook in Hocuspocus Server config — runs before WS handshake at HTTP upgrade layer
- Bare WebSocket connections without JWT now receive HTTP 401 response and socket is immediately destroyed
- Valid JWT connections pass through to Y.js protocol handshake normally
- Existing onAuthenticate hook preserved unchanged as protocol-layer defense-in-depth
- TypeScript compiles cleanly (zero errors)

## Task Commits

Each task was committed atomically:

1. **Task 1: Add onUpgrade transport-level JWT gate to Hocuspocus server** - `b3ddde2` (feat)

**Plan metadata:** (docs commit — see below)

## Files Created/Modified

- `apps/server/src/hocuspocus.ts` - Added `import { URL } from 'url'` and `onUpgrade` hook with JWT validation, 401 rejection, and socket teardown

## Decisions Made

- Token from `?token=` query param is primary extraction path (matches HocuspocusProvider's behavior in Phase 7)
- `Authorization: Bearer` header is secondary path for testing convenience
- `throw undefined` (falsy) is required — truthy throws escalate to uncaught process exception; falsy suppresses Hocuspocus `handleUpgrade`
- `socket.destroy()` must be called explicitly AFTER `socket.write()` since Hocuspocus does not auto-destroy the socket on hook rejection

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None - the debug session notes in the plan (hocuspocus-bare-ws-auth.md) provided complete information about the onUpgrade contract.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Transport-level auth is now complete: bare connections are rejected at HTTP upgrade time before any Y.js protocol bytes flow
- Phase 7 HocuspocusProvider integration should pass `?token=<ws-token>` in the connection URL — this matches the primary extraction path implemented here
- The two-layer auth model (onUpgrade for transport + onAuthenticate for protocol) is complete and ready for end-to-end testing

---
*Phase: 06-hocuspocus-server*
*Completed: 2026-03-28*
