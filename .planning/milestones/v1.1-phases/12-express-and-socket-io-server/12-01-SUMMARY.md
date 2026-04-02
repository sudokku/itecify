---
phase: 12-express-and-socket-io-server
plan: 01
subsystem: api
tags: [express, socket.io, docker, sandbox, terminal, websocket]

# Dependency graph
requires:
  - phase: 10-sandboxmanager-and-codeexecutor
    provides: CodeExecutor (writeFiles, executeWithTimeout async generator), SandboxManager
  - phase: 11-container-pool
    provides: ContainerPool (acquire, release, sweep, warmup, drain, stats)
  - phase: 09-sandbox-images-and-socket-contracts
    provides: ClientToServerEvents, ServerToClientEvents, PORTS, SANDBOX constants
provides:
  - Express + Socket.io server on port 3002 with CORS for localhost:3000
  - sandbox:run full flow — pool acquire, writeFiles, executeWithTimeout, collaborative room broadcast
  - sandbox:stop — container release and bash session teardown
  - terminal:input — keystroke routing to persistent bash session (any room member)
  - Disconnect cleanup — container release after 5s if room is empty
  - Version guard — concurrent sandbox:run replaces previous session cleanly
  - /api/health REST endpoint with pool stats
affects:
  - 13-frontend-terminal-components
  - 14-end-to-end-validation

# Tech tracking
tech-stack:
  added: [express@5, socket.io@4, @types/express]
  patterns: [Socket.io project room broadcast (io.to(room)), module-level session Map with version guard, persistent bash session via Tty:true exec]

key-files:
  created:
    - apps/server/src/sandbox-socket.ts
  modified:
    - apps/server/src/express.ts
    - apps/server/package.json

key-decisions:
  - "io.to(room).emit() used for all terminal:output and sandbox:status events — includes sender in broadcast unlike socket.to(room)"
  - "startBashSession uses Tty:true, no demuxStream — consistent with Phase 12 RESEARCH finding that TTY mode merges stdout+stderr"
  - "SessionEntry.version = Date.now() used as stale-stream guard inside executeWithTimeout for-await loop"
  - "5-second disconnect timer checks io.sockets.adapter.rooms.get(room).size before releasing — handles multi-tab scenario"
  - "registerSandboxSocket takes docker parameter from express.ts — single shared Docker instance, not per-handler"

patterns-established:
  - "Socket.io event delegation pattern: express.ts creates io + pool, passes both to registerSandboxSocket(io, pool, docker)"
  - "Project room naming: project:{projectId} — all room members receive collaborative events"
  - "Replace semantics: sandbox:run checks sessions.get(projectId) and releases existing before acquiring new"

requirements-completed: [SRV-02]

# Metrics
duration: 2min
completed: 2026-03-29
---

# Phase 12 Plan 01: Express + Socket.io Server Summary

**Express + Socket.io server on port 3002 bridging ContainerPool and CodeExecutor to Socket.io clients with collaborative project-room broadcasting, persistent bash sessions, and version-guarded concurrent run replacement**

## Performance

- **Duration:** ~2 min
- **Started:** 2026-03-29T02:17:41Z
- **Completed:** 2026-03-29T02:19:10Z
- **Tasks:** 2
- **Files modified:** 3 (express.ts, sandbox-socket.ts, package.json)

## Accomplishments
- Express + Socket.io server fully wired on port 3002 with CORS for localhost:3000, ContainerPool startup (sweep + warmup), drain on SIGINT/SIGTERM, and /api/health endpoint
- sandbox-socket.ts handles all five success criteria: sandbox:run with pool acquire + file write + execution streaming, sandbox:stop, terminal:input to persistent bash, disconnect cleanup with 5s timer, and concurrent run replacement with version guard
- TypeScript compilation passes with no errors across the full server project

## Task Commits

1. **Task 1: Install dependencies and create Express + Socket.io server entry point** - `14f31ab` (feat)
2. **Task 2: Create sandbox-socket.ts with all event handlers and session management** - `2b48f91` (feat)

**Plan metadata:** (docs commit follows)

## Files Created/Modified
- `apps/server/src/express.ts` - Full Express + Socket.io server entry point (replaced stub)
- `apps/server/src/sandbox-socket.ts` - All sandbox/terminal Socket.io event handlers (new file)
- `apps/server/package.json` - Added express, socket.io, @types/express dependencies

## Decisions Made
- `io.to(room).emit()` used for all broadcasts — sender must also receive terminal output
- `startBashSession` uses `Tty: true` with no `demuxStream` — TTY mode merges stdout+stderr into single stream
- `SessionEntry.version = Date.now()` stale-stream guard prevents old execution chunks appearing after new run starts
- Single shared `Docker` instance created in express.ts and passed to both `ContainerPool` and `registerSandboxSocket` — avoids multiple daemon connections

## Deviations from Plan
None - plan executed exactly as written.

## Issues Encountered
None - TypeScript compiled cleanly on first attempt.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Express server (port 3002) is fully operational with all sandbox and terminal events implemented
- Frontend Terminal component (Phase 13) can connect to `ws://localhost:3002` and emit `sandbox:run` to start execution
- /api/health endpoint available for integration testing
- No blockers

---
*Phase: 12-express-and-socket-io-server*
*Completed: 2026-03-29*
