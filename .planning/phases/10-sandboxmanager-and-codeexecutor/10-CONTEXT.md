# Phase 10: SandboxManager and CodeExecutor - Context

**Gathered:** 2026-03-29
**Status:** Ready for planning

<domain>
## Phase Boundary

Build the Docker container lifecycle manager and code execution engine in `apps/server/src/sandbox/`:

- **SandboxManager**: create containers with enforced resource limits + security hardening, destroy containers, emit lifecycle status events
- **CodeExecutor**: write files into a running container via `putArchive`, execute code with a 30-second AbortController timeout, stream stdout/stderr back to the caller

**Scope anchor:** Phase 10 is backend-only. No pool (Phase 11), no Socket.io wiring (Phase 12), no frontend (Phase 13). All deliverables are verifiable with direct TypeScript calls and `docker inspect` — no running socket server required.

</domain>

<decisions>
## Implementation Decisions

### Streaming Output API
- **D-01:** `executeWithTimeout()` is an **async generator** that yields `{stream: 'stdout' | 'stderr', data: string}` chunks. On 30-second timeout: throws a `TimeoutError` (not a silent rejection). The container continues running — only the exec process is killed. Phase 12 consumes this with `for await (const chunk of executor.executeWithTimeout(...))`.

### Status Event Mechanism
- **D-02:** `SandboxManager extends EventEmitter`. Lifecycle transitions emit `('status', containerId, status)` where status matches `SandboxStatus` from `@itecify/shared`. Phase 12 wires this with `sandboxManager.on('status', (id, status) => io.to(...).emit('sandbox:status', id, status))`. Phase 10 tests just add `.on('status', ...)` listeners directly — no socket server needed.

### Module Structure
- **D-03:** Code lives in `apps/server/src/sandbox/` as three files:
  - `SandboxManager.ts` — container create/destroy, status event emission
  - `CodeExecutor.ts` — `writeFiles()` (putArchive) + `executeWithTimeout()` (async generator)
  - `types.ts` — shared internal types: `SandboxOptions`, `ExecChunk`, `TimeoutError`
- Phase 11 (pool) imports and wraps `SandboxManager`. Phase 12 imports both `SandboxManager` and `CodeExecutor`.

### Container Security Hardening
- **D-04:** `SandboxManager.create()` applies full lockdown beyond resource limits:
  ```
  HostConfig: {
    Memory: 256 * 1024 * 1024,       // from SANDBOX.MEMORY_LIMIT
    NanoCpus: 500_000_000,            // from SANDBOX.CPU_LIMIT (0.5 cores)
    PidsLimit: 100,                   // from SANDBOX.PID_LIMIT
    NetworkMode: 'none',              // no outbound internet
    CapDrop: ['ALL'],                 // drop all Linux capabilities
    ReadonlyRootfs: false             // writable — putArchive requires it
  }
  ```
  All limit values imported from `@itecify/shared` SANDBOX constants — never hardcoded.

### Abuse Protection
- **D-05:** No command-level interception or code scanning. The existing sandbox layers provide sufficient protection:
  - PidsLimit: 100 → fork bombs die
  - 30s exec timeout → infinite loops killed
  - NetworkMode: none → no exfiltration
  - Non-root user (uid 1000) → cannot modify /bin, /etc, /usr
  - CapDrop: ALL → no privilege escalation
  - Container destroy → cleans up any FS damage from `rm -rf`

### Container Labeling
- **D-06:** All containers created by SandboxManager must have the label `itecify-sandbox=true` applied at create time. Phase 11 sweeper uses this label to identify and clean up zombie containers from previous crashes.

### Claude's Discretion
- Exact `docker inspect` field names for verifying resource limits in tests
- Whether `dockerode` is installed as a dependency of `apps/server` or a new package — follow existing pattern (add to `apps/server/package.json`)
- Internal error handling for Docker API failures (retry logic, specific error types beyond TimeoutError)
- `writeFiles()` target path inside container (e.g., `/home/node/workspace/` or `/workspace/`) — choose a consistent, writable path for uid 1000

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requirements (must satisfy exactly)
- `.planning/REQUIREMENTS.md` §SBOX-01 — container create with specified language (node or python)
- `.planning/REQUIREMENTS.md` §SBOX-02 — code execution with real-time streaming via Socket.io (port 3002)
- `.planning/REQUIREMENTS.md` §SBOX-03 — resource constraints: 256MB, 0.5 CPU, 100 PIDs, 30s exec, 15min idle
- `.planning/REQUIREMENTS.md` §SBOX-04 — container kill/stop
- `.planning/REQUIREMENTS.md` §SBOX-05 — sandbox:status events at lifecycle transitions

### Phase Success Criteria (from ROADMAP.md §Phase 10)
1. Container created via `SandboxManager.create('node')` has 256MB memory, 0.5 CPU, 100 PIDs, no network access, all Linux capabilities dropped — verifiable via `docker inspect`
2. Files written via `executor.writeFiles()` appear at correct paths with uid:gid 1000:1000
3. `executor.executeWithTimeout()` streams stdout and stderr as separate chunks within 500ms of first output
4. Script running longer than 30s is killed; caller receives timeout signal; container continues running
5. `SandboxManager.destroy(containerId)` stops and removes container; status events emitted at correct transitions

### Existing Shared Contracts (must read before implementing)
- `packages/shared/src/socket-events.ts` — SandboxStatus type, sandbox:status/sandbox:error event shapes
- `packages/shared/src/constants.ts` — SANDBOX constants (MEMORY_LIMIT, CPU_LIMIT, PID_LIMIT, EXEC_TIMEOUT_MS, IDLE_TIMEOUT_MS) — import these, never hardcode

### Prior Phase Context
- `.planning/phases/09-sandbox-images-and-socket-contracts/09-CONTEXT.md` — tar-stream override, language union, socket event decisions

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `packages/shared/src/constants.ts` SANDBOX object: all limit values already defined — import directly
- `packages/shared/src/socket-events.ts` SandboxStatus type: `'creating' | 'running' | 'idle' | 'stopped' | 'error'` — use this in status emissions
- `packages/sandbox-images/node/` and `packages/sandbox-images/python/` — images are built as `itecify/node-sandbox` and `itecify/python-sandbox` (Phase 9 complete)

### Established Patterns
- TypeScript strict mode throughout — no `any` casts
- `@itecify/shared` imported via workspace dependency — add to `apps/server/package.json` if not present (it already is)
- Server currently has no `dockerode` dependency — must be added to `apps/server/package.json`
- `tar-stream@^2.2.0` override is in root `package.json` `overrides` field (Phase 9) — protects `putArchive`

### Integration Points
- Phase 11 (Container Pool) imports `SandboxManager` from `./sandbox/SandboxManager` — wraps create/destroy with pool logic
- Phase 12 (Express/Socket.io) imports both `SandboxManager` and `CodeExecutor` — wires status events to socket rooms and async generator to `terminal:output` emissions
- `apps/server/src/express.ts` is currently a stub — Phase 12 replaces it; Phase 10 does not touch it

</code_context>

<specifics>
## Specific Ideas

- The async generator API was explicitly chosen over EventEmitter and callbacks for `executeWithTimeout()` — Phase 12's `for await` loop is the intended consumption pattern
- Container labels (`itecify-sandbox=true`) are required even though the Phase 11 sweeper isn't built yet — apply them now to avoid a Phase 11 gotcha

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 10-sandboxmanager-and-codeexecutor*
*Context gathered: 2026-03-29*
