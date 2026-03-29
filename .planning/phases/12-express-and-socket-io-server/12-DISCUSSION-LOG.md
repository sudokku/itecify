# Phase 12: Express and Socket.io Server - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-03-29
**Phase:** 12-express-and-socket-io-server
**Areas discussed:** Multi-user stdin, Concurrent sandbox:run, sandbox:stop semantics, Server file structure

---

## Multi-user stdin

| Option | Description | Selected |
|--------|-------------|----------|
| All room members | Any socket in project:${projectId} can write to bash session. Pair-programming UX. Simpler server logic. | ✓ |
| Initiator only | Only the socket that emitted sandbox:run can send terminal:input. Others read-only. Requires tracking initiator socketId. | |

**User's choice:** All room members
**Notes:** No follow-up questions — decision was clear.

---

## Concurrent sandbox:run

| Option | Description | Selected |
|--------|-------------|----------|
| Replace | Release old container, acquire fresh one, start new execution. sandbox:status → stopped then creating. | ✓ |
| Reject with error | Emit sandbox:error, ignore second run. Requires explicit stop first. | |
| Queue | Hold second run until current finishes. Risk of unbounded queue. | |

**User's choice:** Replace
**Notes:** Clean slate per Run click.

---

## sandbox:stop semantics

| Option | Description | Selected |
|--------|-------------|----------|
| Release to pool | Full container release. Bash session torn down. sandbox:status → stopped. Consistent with disconnect cleanup. | ✓ |
| Kill exec, keep container | SIGINT/SIGKILL running process, keep container+bash. sandbox:status → idle. Session state accumulates. | |

**User's choice:** Release to pool
**Notes:** Consistent with SC-4 disconnect behavior.

---

## Server file structure

| Option | Description | Selected |
|--------|-------------|----------|
| Dedicated handler module | express.ts thin (init + startup), sandbox-socket.ts for all handlers. Future AI events add their own module. | ✓ |
| Single express.ts | Everything inline. Simpler now but grows as AI events are added. | |

**User's choice:** Dedicated handler module
**Notes:** Selected the preview showing `express.ts + sandbox-socket.ts + sandbox/` layout.

---

## Claude's Discretion

- In-memory session map shape
- Bash session stream wiring (dockerode exec with Tty)
- Disconnect cleanup timer implementation
- Dependencies to add to package.json
- CORS origin configuration

## Deferred Ideas

None.
