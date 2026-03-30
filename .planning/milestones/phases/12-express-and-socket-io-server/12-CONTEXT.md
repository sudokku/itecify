# Phase 12: Express and Socket.io Server - Context

**Gathered:** 2026-03-29
**Status:** Ready for planning

<domain>
## Phase Boundary

Wire `apps/server/src/express.ts` and a new `apps/server/src/sandbox-socket.ts` module to handle all sandbox and terminal Socket.io events on port 3002:

- Accept Socket.io connections from localhost:3000 (CORS)
- Emit `sandbox:run` → acquire container from `ContainerPool`, write files via `CodeExecutor`, stream `terminal:output` events to the project room
- Maintain a persistent bash session per container for `terminal:input` → `terminal:output` bidirectional I/O
- Emit `sandbox:stop` → release container back to pool
- Clean up container on socket disconnect (within 5 seconds)
- Broadcast all `terminal:output` events to all members of `project:${projectId}` room

**Scope anchor:** Backend socket wiring only. No frontend (Phase 13), no standalone test page (Phase 14), no AI socket events (future phase).

</domain>

<decisions>
## Implementation Decisions

### Multi-user Terminal Input
- **D-01:** All room members can send `terminal:input` — any socket connected to `project:${projectId}` can write to the container's bash session. No initiator-only restriction. Enables pair-programming at the terminal. Server logic: broadcast stdin from any socket in the room to the persistent bash stream.

### Concurrent sandbox:run
- **D-02:** Replace — when `sandbox:run` arrives for a `projectId` that already has an active container, release the existing container back to the pool, acquire a fresh one, write the new files, and start execution. Clean slate per Run click. Emit `sandbox:status → 'stopped'` for the old session and `sandbox:status → 'creating'` for the new one.

### sandbox:stop Semantics
- **D-03:** Full release — `sandbox:stop` releases the container back to `ContainerPool` and tears down the bash session. No session state carries over. `sandbox:status → 'stopped'` emitted to room. Consistent with disconnect cleanup (SC-4).

### Server File Structure
- **D-04:** Two-file split:
  - `apps/server/src/express.ts` — server init, CORS config, Socket.io attachment, `pool.sweep()` + `pool.warmup()` startup sequence, then delegates to `sandbox-socket.ts`
  - `apps/server/src/sandbox-socket.ts` — all sandbox and terminal event handlers, project room management, session state map (`projectId → { containerId, bashStream }`)
  - Future AI events (Phase 14) will add their own handler module, not pollute express.ts

### Claude's Discretion
- In-memory session map type (`Map<string, SessionEntry>` shape — choose ergonomic fields)
- Bash session implementation — dockerode exec with `{ AttachStdin: true, AttachStdout: true, AttachStderr: true, Tty: true }` kept open for the container lifetime; Claude picks the stream wiring pattern
- Disconnect cleanup timer (5s) — `setTimeout` after `socket.on('disconnect')` before releasing; Claude handles the implementation
- Dependencies to add: `express`, `socket.io`, `@types/express` — Claude adds to `apps/server/package.json`
- CORS `origin` value: `process.env.CORS_ORIGIN ?? 'http://localhost:3000'` or hardcoded for dev — Claude picks

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requirements (must satisfy exactly)
- `.planning/REQUIREMENTS.md` §SRV-02 — Express + Socket.io server event specification

### Phase Success Criteria (from ROADMAP.md §Phase 12)
1. Socket.io client connecting from localhost:3000 completes handshake without CORS error
2. `sandbox:run` → acquire pool container → write files → execute → stream `terminal:output` events to project room
3. Two browser tabs in same room both receive every `terminal:output` event
4. Browser tab disconnect → container stopped and returned to pool within 5 seconds
5. `terminal:input` → container's persistent bash session → response as `terminal:output`; Ctrl+C terminates process without killing container

### Existing Shared Contracts
- `packages/shared/src/socket-events.ts` — `ServerToClientEvents`, `ClientToServerEvents`, `SandboxStatus` — all event signatures are fixed; implement exactly as typed
- `packages/shared/src/constants.ts` — `PORTS.EXPRESS` (3002) — never hardcode port

### Prior Phase Context and Existing Code
- `.planning/phases/11-container-pool/11-CONTEXT.md` — ContainerPool API decisions (D-07/D-08: composition, exports from `./sandbox`)
- `apps/server/src/sandbox/index.ts` — exports `ContainerPool`, `CodeExecutor`, `SandboxManager`
- `apps/server/src/sandbox/ContainerPool.ts` — `acquire(language)`, `release(containerId, language)`, `sweep()`, `warmup()`, `drain()`
- `apps/server/src/sandbox/CodeExecutor.ts` — `writeFiles(containerId, files)`, `executeWithTimeout(containerId, entrypoint, language)` async generator
- `apps/server/src/express.ts` — current stub (HTTP only, no Socket.io) — Phase 12 replaces this

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `ContainerPool.acquire(language)` → `Promise<string>` (containerId) — sub-500ms allocation from pre-warmed pool
- `ContainerPool.release(containerId, language)` — returns container to pool; idle timer starts
- `ContainerPool.sweep()` — remove zombie containers; call before `warmup()`
- `ContainerPool.warmup()` — pre-warm `SANDBOX_POOL_SIZE` containers per language; call at server start
- `CodeExecutor.writeFiles(containerId, files)` — injects `Record<string, string>` into container via tar-stream/putArchive
- `CodeExecutor.executeWithTimeout(containerId, entrypoint, language)` — async generator yielding `ExecChunk { stream, data }`; throws `TimeoutError` after 30s
- `PORTS.EXPRESS`, `SANDBOX.EXEC_TIMEOUT_MS`, `SANDBOX.IDLE_TIMEOUT_MS` from `@itecify/shared`

### Established Patterns
- One concern per file in `apps/server/src/sandbox/` — follow same pattern in `apps/server/src/`
- `SandboxManager extends EventEmitter` — status event pattern; Socket.io handler emits `sandbox:status` to room at each lifecycle change
- All limit values from `@itecify/shared` constants — never hardcode
- TypeScript strict mode throughout

### Integration Points
- `express.ts` stub is currently a bare `http.createServer().listen()` — Phase 12 replaces it with Express app + Socket.io server
- `apps/server/package.json` needs `express`, `socket.io`, `@types/express` added as dependencies
- Pool init sequence in `express.ts`: `await pool.sweep()` → `await pool.warmup()` → `server.listen(PORTS.EXPRESS)`

</code_context>

<specifics>
## Specific Ideas

- The two-file split (express.ts + sandbox-socket.ts) was chosen to keep the server entry point scannable and to allow Phase 14 AI socket events to be added as a separate module without touching sandbox logic.
- Replace semantics on concurrent `sandbox:run` means the server must handle an in-flight acquire/execute being interrupted — implement with an AbortController or a session version counter to discard stale chunks.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 12-express-and-socket-io-server*
*Context gathered: 2026-03-29*
