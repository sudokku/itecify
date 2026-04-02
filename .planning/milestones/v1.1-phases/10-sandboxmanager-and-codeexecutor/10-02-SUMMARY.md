---
phase: 10-sandboxmanager-and-codeexecutor
plan: 02
subsystem: infra
tags: [docker, dockerode, sandbox, lifecycle, events, integration-test]

# Dependency graph
requires:
  - phase: 10-sandboxmanager-and-codeexecutor
    plan: 01
    provides: "SandboxManager stub, IMAGE_MAP, MEMORY_BYTES, NANOCPUS constants"
  - phase: 09-sandbox-images-and-socket-contracts
    provides: "SANDBOX constants and SandboxStatus type from @itecify/shared"
provides:
  - "Full SandboxManager.create() implementation with Docker HostConfig security lockdown"
  - "Full SandboxManager.destroy() implementation with container stop+remove lifecycle"
  - "Status event emission: creating, running, stopped, error at correct transitions"
  - "Integration test verifying all 5 HostConfig fields via docker inspect"
affects:
  - "10-03: CodeExecutor uses SandboxManager to create containers for code execution"
  - "11: ContainerPool.create() delegates to SandboxManager.create()"
  - "12: Express server wires SandboxManager status events to socket clients"

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "pending-${Date.now()} temporary ID used for status events before container ID is available"
    - "try/catch wrapping createContainer+start — error emits status=error on pendingId before re-throw"
    - "container.stop({ t: 5 }) followed by container.remove({ force: true }) — stop errors ignored (already stopped), remove errors are fatal"
    - "HostConfig.Memory uses MEMORY_BYTES (number) not SANDBOX.MEMORY_LIMIT (string)"
    - "HostConfig.NanoCpus uses NANOCPUS (number) not SANDBOX.CPU_LIMIT (float)"

key-files:
  created:
    - apps/server/src/sandbox/__tests__/sandbox-manager.integration.ts
  modified:
    - apps/server/src/sandbox/SandboxManager.ts

key-decisions:
  - "pending-${Date.now()} prefix used for pre-creation status ID — avoids empty string edge case for creating/error event listeners downstream"
  - "ReadonlyRootfs: false explicitly set — required for putArchive (Plan 10-03 CodeExecutor.writeFiles)"
  - "container.stop errors silently ignored — container may already be stopped; remove({ force: true }) is the authoritative cleanup"

# Metrics
duration: 111s
completed: 2026-03-29
---

# Phase 10 Plan 02: SandboxManager create() and destroy() Implementation Summary

**Full Docker HostConfig lockdown implemented: 256MB memory, 0.5 CPU (500M nanocpus), 100 PIDs, no network, all caps dropped — verified via docker inspect integration test**

## Performance

- **Duration:** 111s (~2 min)
- **Started:** 2026-03-29T00:27:12Z
- **Completed:** 2026-03-29T00:29:03Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- Replaced SandboxManager.create() stub with full Docker container creation including HostConfig security lockdown
- Replaced SandboxManager.destroy() stub with stop+remove lifecycle and event emission
- Status events emitted at correct transitions: creating (pre-creation), running (after start), stopped (after remove), error (on failure)
- Integration test verifies all 5 HostConfig fields (Memory, NanoCpus, PidsLimit, NetworkMode, CapDrop) via docker inspect
- TypeScript compiles cleanly with zero errors

## Task Commits

Each task was committed atomically:

1. **Task 1: Implement SandboxManager.create() and destroy()** - `bc78a51` (feat)
2. **Task 2: Add integration test verifying docker inspect** - `fdaf362` (feat)

## Files Created/Modified
- `apps/server/src/sandbox/SandboxManager.ts` - Full create() and destroy() implementation replacing stubs
- `apps/server/src/sandbox/__tests__/sandbox-manager.integration.ts` - Integration test script (tsx, node:assert)

## Decisions Made
- `pending-${Date.now()}` used as placeholder ID for pre-creation status events — avoids empty string and gives event consumers a correlatable ID for the creating/error pair
- `ReadonlyRootfs: false` explicitly set in HostConfig — required for Plan 10-03 CodeExecutor.writeFiles() which uses putArchive to inject files
- stop() errors silently swallowed — container may already have stopped; remove({ force: true }) is the authoritative cleanup action

## Deviations from Plan

None — plan executed exactly as written. Note: node_modules were absent in the agent worktree (cherry-picked source files from the Plan 10-01 implementation worktree), requiring `npm install` before TypeScript compilation. This was a worktree setup concern, not a plan deviation.

## Known Stubs

None — SandboxManager.create() and destroy() are fully implemented. No placeholder text or hardcoded empty values.

## Verification Results

1. `npx tsc --noEmit` — exit 0, zero errors
2. Integration test output:
   ```
   SC-1: Creating node sandbox...
     Container: a885882b7348
     PASS: All HostConfig fields verified
   SC-5: Verifying status events...
     Destroying container...
     PASS: Status events verified

   All SandboxManager assertions passed!
   ```
3. `docker ps --filter label=itecify-sandbox -q` — empty (no containers left running)

## Self-Check: PASSED

- FOUND: apps/server/src/sandbox/SandboxManager.ts
- FOUND: apps/server/src/sandbox/__tests__/sandbox-manager.integration.ts
- FOUND: commit bc78a51 (Task 1)
- FOUND: commit fdaf362 (Task 2)
