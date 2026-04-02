# Phase 10: SandboxManager and CodeExecutor - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-03-29
**Phase:** 10-sandboxmanager-and-codeexecutor
**Areas discussed:** Streaming API shape, Status event mechanism, Module structure, Container security surface, Abuse protection

---

## Streaming API Shape

| Option | Description | Selected |
|--------|-------------|----------|
| Async generator | yields {stream, data} chunks; throws TimeoutError on 30s | ✓ |
| EventEmitter | returns emitter with 'data'/'timeout'/'exit' events | |
| Callbacks | executeWithTimeout(containerId, cmd, {onData, onTimeout, onExit}) | |

**User's choice:** Async generator
**Notes:** Phase 12 consumption pattern is `for await (const chunk of executor.executeWithTimeout(...))`. TimeoutError thrown (not a silent rejection). Container continues running after timeout — only the exec process is killed.

---

## Status Event Mechanism

| Option | Description | Selected |
|--------|-------------|----------|
| EventEmitter base class | SandboxManager extends EventEmitter, emits('status', containerId, status) | ✓ |
| Callback injection | Constructor accepts optional onStatus(containerId, status) callback | |
| Return status in Promise | create() resolves with {containerId, status} | |

**User's choice:** EventEmitter base class
**Notes:** Standard Node.js pattern. Phase 10 tests add `.on('status', ...)` directly — no socket server needed. Phase 12 wires with `sandboxManager.on('status', (id, status) => io.to(...).emit(...))`.

---

## Module Structure

| Option | Description | Selected |
|--------|-------------|----------|
| src/sandbox/ with two files | SandboxManager.ts + CodeExecutor.ts + types.ts | ✓ |
| Single src/sandbox.ts | Everything in one file | |

**User's choice:** src/sandbox/ directory with three files
**Notes:** Clean boundary enables Phase 11 to import and wrap only SandboxManager. Phase 12 imports both. Shared internal types in types.ts.

---

## Container Security Surface

| Option | Description | Selected |
|--------|-------------|----------|
| Full lockdown | NetworkMode: 'none', CapDrop: ['ALL'], writable rootfs | ✓ |
| Full lockdown + read-only rootfs | Same + ReadonlyRootfs: true with tmpfs mount | |

**User's choice:** Full lockdown (writable rootfs)
**Notes:** ReadonlyRootfs skipped because writeFiles via putArchive requires a writable container filesystem. NetworkMode: 'none' and CapDrop: ['ALL'] applied.

---

## Abuse Protection

| Option | Description | Selected |
|--------|-------------|----------|
| PID limit + timeout, trust the sandbox | Rely on existing layers (PidsLimit, 30s timeout, non-root, CapDrop) | ✓ |
| Add --ulimit nofile limit | Also add file descriptor ulimit (nofile=1024:1024) | |
| Block dangerous commands | Wrap bash to intercept rm -rf, kill, etc. | |

**User's choice:** Trust the sandbox layers
**Notes:** User added this area via free text. Decision: no command-level scanning or interception. The 5 existing protection layers are sufficient for a dev sandbox. No extra ulimit added.

---

## Claude's Discretion

- Exact dockerode API for container create, exec, putArchive
- Internal error handling for Docker API failures
- Target path for writeFiles inside container
- Whether to add @types/dockerode alongside dockerode

