---
phase: 10-sandboxmanager-and-codeexecutor
plan: 01
subsystem: infra
tags: [docker, dockerode, tar-stream, typescript, sandbox, types]

# Dependency graph
requires:
  - phase: 09-sandbox-images-and-socket-contracts
    provides: "SandboxStatus type and SANDBOX constants used by SandboxManager"
provides:
  - "SandboxLanguage type union (node | python)"
  - "ExecChunk interface for streaming stdout/stderr"
  - "SandboxOptions interface"
  - "TimeoutError class extending Error"
  - "SandboxManager stub class extending EventEmitter with create() and destroy() stubs"
  - "CodeExecutor stub class with writeFiles() and executeWithTimeout() async generator stubs"
  - "Barrel index.ts re-exporting all sandbox types and classes"
affects:
  - "10-02: SandboxManager implementation imports SandboxManager from this plan"
  - "10-03: CodeExecutor implementation imports CodeExecutor from this plan"
  - "11: ContainerPool uses SandboxManager and CodeExecutor"

# Tech tracking
tech-stack:
  added: [dockerode@4.0.10, tar-stream@2.2.0, "@types/dockerode@4.0.1"]
  patterns:
    - "tar-stream overrides field in root package.json pins v2.x to prevent dockerode transitive v3 resolution"
    - "SandboxManager extends EventEmitter for status event emission"
    - "AsyncGenerator signature for streaming code execution output"
    - "Stub-first pattern: method bodies throw 'Not implemented' for downstream plans to fill"

key-files:
  created:
    - apps/server/src/sandbox/types.ts
    - apps/server/src/sandbox/SandboxManager.ts
    - apps/server/src/sandbox/CodeExecutor.ts
    - apps/server/src/sandbox/index.ts
  modified:
    - apps/server/package.json
    - apps/server/tsconfig.json
    - package.json

key-decisions:
  - "tar-stream@^2.2.0 pinned via npm overrides in root package.json — prevents dockerode transitive v3 resolution that breaks putArchive"
  - "ignoreDeprecations: 6.0 added to apps/server tsconfig — TypeScript 6 deprecates moduleResolution: node; silences error without changing Node CommonJS resolution behavior"
  - "export type used for type-only re-exports in index.ts — required by isolatedModules: true flag in tsconfig.base.json"

patterns-established:
  - "Sandbox module barrel: all imports from apps/server go through apps/server/src/sandbox/index.ts"
  - "MEMORY_BYTES and NANOCPUS conversion constants co-located in SandboxManager.ts for Plan 10-02"

requirements-completed: [SBOX-01, SBOX-03]

# Metrics
duration: 3min
completed: 2026-03-29
---

# Phase 10 Plan 01: SandboxManager and CodeExecutor Foundation Summary

**dockerode/tar-stream v2 installed, sandbox type contracts and EventEmitter-based SandboxManager/CodeExecutor stubs compiled with TypeScript strict mode**

## Performance

- **Duration:** 3 min
- **Started:** 2026-03-29T09:41:26Z
- **Completed:** 2026-03-29T09:44:00Z
- **Tasks:** 2
- **Files modified:** 7

## Accomplishments
- Installed dockerode, tar-stream@2.2.0 (v2 pinned), and @types/dockerode in apps/server
- Created sandbox type contracts: SandboxLanguage, ExecChunk, SandboxOptions, TimeoutError
- Created SandboxManager stub (EventEmitter) and CodeExecutor stub with correct method signatures
- TypeScript strict compilation passes zero errors

## Task Commits

Each task was committed atomically:

1. **Task 1: Install dependencies and create sandbox types** - `fd12e3b` (feat)
2. **Task 2: Create stub classes and barrel export** - `bbe75bd` (feat)

**Plan metadata:** (to be committed with SUMMARY.md)

## Files Created/Modified
- `apps/server/src/sandbox/types.ts` - SandboxLanguage, ExecChunk, SandboxOptions, TimeoutError
- `apps/server/src/sandbox/SandboxManager.ts` - Stub class extending EventEmitter with create() and destroy()
- `apps/server/src/sandbox/CodeExecutor.ts` - Stub class with writeFiles() and executeWithTimeout() async generator
- `apps/server/src/sandbox/index.ts` - Barrel re-export for all sandbox symbols
- `apps/server/package.json` - Added dockerode, tar-stream@^2.2.0, @types/dockerode
- `apps/server/tsconfig.json` - Added ignoreDeprecations: 6.0
- `package.json` - Added overrides: { tar-stream: ^2.2.0 }

## Decisions Made
- tar-stream pinned to v2.x via root npm overrides — v3 breaks putArchive used in Plan 10-03
- `ignoreDeprecations: "6.0"` added to server tsconfig — TypeScript 6 deprecates `moduleResolution: node` but Node CommonJS semantics are still needed; this silences the error without changing behavior
- `export type` used for interface/type re-exports in index.ts — required by `isolatedModules: true` inherited from tsconfig.base.json

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Added tar-stream overrides to root package.json**
- **Found during:** Task 1 (dependency install)
- **Issue:** `npm install tar-stream` in apps/server installed v3.1.8 instead of v2.x; plan mentioned root override but it wasn't in package.json
- **Fix:** Added `"overrides": { "tar-stream": "^2.2.0" }` to root package.json, updated apps/server/package.json to spec `^2.2.0`
- **Files modified:** package.json, apps/server/package.json
- **Verification:** `npm ls tar-stream --workspace=apps/server` shows 2.2.0
- **Committed in:** fd12e3b (Task 1 commit)

**2. [Rule 3 - Blocking] Added ignoreDeprecations to server tsconfig**
- **Found during:** Task 2 (TypeScript compilation)
- **Issue:** TypeScript 6 treats `moduleResolution: node` as deprecated `node10`, exits with code 2
- **Fix:** Added `"ignoreDeprecations": "6.0"` to apps/server/tsconfig.json per TypeScript error recommendation
- **Files modified:** apps/server/tsconfig.json
- **Verification:** `npx tsc --noEmit` exits 0
- **Committed in:** bbe75bd (Task 2 commit)

**3. [Rule 3 - Blocking] Fixed index.ts to use export type for type-only re-exports**
- **Found during:** Task 2 (TypeScript compilation)
- **Issue:** `isolatedModules: true` in tsconfig.base.json requires `export type` for interfaces/type aliases
- **Fix:** Changed index.ts to `export type { SandboxLanguage, ExecChunk, SandboxOptions }` and `export { TimeoutError }` (class, not type)
- **Files modified:** apps/server/src/sandbox/index.ts
- **Verification:** `npx tsc --noEmit` exits 0
- **Committed in:** bbe75bd (Task 2 commit)

---

**Total deviations:** 3 auto-fixed (3 blocking)
**Impact on plan:** All auto-fixes necessary for TypeScript compilation to pass. No scope creep.

## Issues Encountered
- TypeScript 6 deprecated `moduleResolution: node` causing exit code 2 on tsc — resolved with `ignoreDeprecations: "6.0"`
- `isolatedModules: true` requiring `export type` for type re-exports — standard TypeScript pattern applied

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- sandbox/types.ts exports all type contracts for Plans 10-02 and 10-03 to implement against
- SandboxManager stub with correct EventEmitter shape ready for Plan 10-02 implementation
- CodeExecutor stub with correct async generator signature ready for Plan 10-03 implementation
- No blockers for downstream plans

---
*Phase: 10-sandboxmanager-and-codeexecutor*
*Completed: 2026-03-29*

## Self-Check: PASSED

- FOUND: apps/server/src/sandbox/types.ts
- FOUND: apps/server/src/sandbox/SandboxManager.ts
- FOUND: apps/server/src/sandbox/CodeExecutor.ts
- FOUND: apps/server/src/sandbox/index.ts
- FOUND: commit fd12e3b (Task 1)
- FOUND: commit bbe75bd (Task 2)
