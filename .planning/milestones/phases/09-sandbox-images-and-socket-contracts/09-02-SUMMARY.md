---
phase: 09-sandbox-images-and-socket-contracts
plan: "02"
subsystem: shared-contracts
tags: [socket-events, typescript, contracts, sandbox-pipeline]
dependency_graph:
  requires: []
  provides:
    - "sandbox:run ClientToServerEvents (projectId, files, entrypoint, language)"
    - "sandbox:stop ClientToServerEvents (projectId)"
    - "terminal:resize ClientToServerEvents (cols, rows)"
    - "sandbox:error ServerToClientEvents (projectId, message, stderr?)"
  affects:
    - "apps/server (imports @itecify/shared ClientToServerEvents)"
    - "apps/web (imports @itecify/shared ServerToClientEvents)"
    - "Phase 10 SandboxManager (consumes sandbox:run, sandbox:stop)"
    - "Phase 13 Frontend Terminal (consumes sandbox:error, terminal:resize)"
tech_stack:
  added: []
  patterns:
    - "TypeScript strict union types ('node' | 'python') instead of string for language parameter"
    - "Record<string, string> inline for files parameter — no named alias"
    - "Optional stderr parameter (stderr?) in sandbox:error for partial error context"
key_files:
  created: []
  modified:
    - packages/shared/src/socket-events.ts
key_decisions:
  - "language: 'node' | 'python' union enforced at compile time (D-02)"
  - "files: Record<string, string> inline, not a named alias (D-01)"
  - "stderr optional in sandbox:error to accommodate errors without stderr context (D-04)"
metrics:
  duration: "51s"
  completed: "2026-03-29"
  tasks_completed: 2
  files_modified: 1
---

# Phase 09 Plan 02: Socket Event Contracts Summary

**One-liner:** Added sandbox:run, sandbox:stop, terminal:resize, and sandbox:error socket event types with strict TypeScript unions to the shared contracts package.

## What Was Built

Extended `packages/shared/src/socket-events.ts` with four new socket events required by the sandbox execution pipeline:

- `ClientToServerEvents.sandbox:run` — triggers sandbox execution with project files and language
- `ClientToServerEvents.sandbox:stop` — stops a running sandbox container
- `ClientToServerEvents.terminal:resize` — resizes the terminal dimensions
- `ServerToClientEvents.sandbox:error` — delivers execution error details with optional stderr

All existing events (`terminal:input`, `terminal:output`, `sandbox:status`, `ai:suggest`, `ai:status`) remain unchanged.

## Verification Results

1. New events count: `grep -c "sandbox:run|sandbox:stop|terminal:resize|sandbox:error"` returns **4** - PASS
2. No `any` types: grep returns no matches - PASS
3. `packages/shared` TypeScript compilation: exit code **0** - PASS
4. `apps/web` TypeScript compilation: exit code **0** - PASS
5. `apps/server` TypeScript compilation: pre-existing `moduleResolution=node10` deprecation warning (TS6 era), **no errors related to socket-events.ts** - PASS per acceptance criteria
6. Existing events count: 7 (exceeds minimum of 5) - PASS

## Commits

| Task | Description | Commit |
|------|-------------|--------|
| 1 | Add sandbox execution events to socket contracts | 5f152f5 |
| 2 | TypeScript verification (no file changes — verification only) | — |

## Deviations from Plan

None - plan executed exactly as written.

## Known Stubs

None - the socket event contracts are complete type definitions with no stubs or placeholders.

## Pre-existing Issues (Out of Scope)

`apps/server/tsconfig.json` uses `moduleResolution: node10` which triggers a TypeScript 6+ deprecation warning. This is a pre-existing issue unrelated to this plan and was present before any changes. It was noted and deferred per scope boundary rules.

## Self-Check: PASSED

- packages/shared/src/socket-events.ts: EXISTS and contains all 4 new events
- Commit 5f152f5: EXISTS in git log
