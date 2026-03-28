# Feature Landscape

**Domain:** Docker sandbox execution engine for a real-time collaborative coding platform
**Milestone:** v1.1 Sandbox Execution Engine
**Researched:** 2026-03-28
**Confidence:** HIGH for table stakes (cross-verified across CodeSandbox, Replit, Gitpod, StackBlitz); MEDIUM for pool complexity tradeoffs (verified via container cold-start literature and dockerode issue tracker)

---

## Scope Note

This document covers features specifically for the **sandbox execution engine** milestone — Docker container lifecycle, real-time code execution, bidirectional terminal, container pool, run button, and standalone test page. It extends the platform-level FEATURES.md (also in this directory) which covers the broader editor/collaboration/AI feature set.

---

## Table Stakes

Features users expect from any execution sandbox. Missing these makes the product feel broken or incomplete. Verified across Replit, CodeSandbox, Gitpod, and StackBlitz.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Visible loading/creation state when sandbox starts | Every platform (Replit, CodeSandbox) shows a spinner/message during container boot. Users will assume the product is broken if nothing happens. | LOW | Status transitions: `creating → running`. Map directly to `SandboxStatus` in socket-events.ts: `'creating' \| 'running' \| 'idle' \| 'stopped' \| 'error'`. |
| Streaming stdout/stderr to terminal as it arrives | Output is not buffered and shown at the end. Users can see `console.log` lines appear in real time. This is a table stake since Replit and CodeSandbox have done it for years. | MEDIUM | Docker exec stream demuxed via `container.modem.demuxStream()`. Piped to xterm.js via Socket.io `terminal:output` event. |
| Stderr displayed visibly distinct from stdout | Users must be able to distinguish errors from normal output. Replit and CodeSandbox both color stderr red or prefix it. | LOW | xterm.js supports ANSI color codes. Prefix stderr with `\x1b[31m` (red) at the server layer before emitting `terminal:output`. |
| Exit code / execution completion signal | Users need to know when execution has finished and whether it succeeded. All platforms show some form of "Process exited with code X." | LOW | Inspect `exec.inspect()` after stream end; emit `sandbox:status` to `'idle'` with exit code metadata. |
| Execution timeout with user-visible message | Long-running scripts must be killed; users must see why it stopped, not a silent hang. Gitpod times out workspaces; Replit kills runaway processes. | MEDIUM | 30s `AbortController` per the constraints. Emit distinguishable error message to terminal before transitioning status to `'error'`. |
| Bidirectional stdin (user can type into terminal) | Replit and CodeSandbox both offer interactive terminals. Read-only output is not a terminal. Users expect to be able to type commands. | HIGH | Persistent bash session via `container.exec` with `Tty: true, AttachStdin: true`. Socket.io `terminal:input` → `stdin.write()`. |
| Terminal resize support (cols × rows) | xterm.js reports the correct dimensions after the `@xterm/addon-fit` plugin runs. Without resize, output wraps incorrectly on all lines longer than 80 chars. | LOW | Call `exec.resize({h, w})` when terminal reports a resize. The fit addon fires `terminal.onResize`. |
| Show/hide terminal without destroying session | Users switch between editor and terminal. Recreating the container or bash session on hide/show introduces latency and destroys process state. CodeSandbox and Replit keep the terminal alive. | MEDIUM | Keep xterm.js instance mounted in a hidden DOM node. Session lives in the container; only re-attach if the WebSocket reconnects. |
| Error state displayed in terminal, not a silent grey box | When a container fails to start or a command errors, users must see a message in the terminal panel, not a blank screen. | LOW | On `sandbox:status → 'error'`, write a formatted error string to xterm.js using `terminal.write()`. Never leave the terminal blank. |
| Status indicator showing current container state | Replit shows a green dot (running), orange (starting), red (stopped). Gitpod has a status bar. Users glance at this before clicking Run. | LOW | Status bar below xterm.js. Text + colored dot driven by `SandboxStatus`. Maps to existing `sandbox:status` event. |

---

## Differentiators

Features that set iTECify's sandbox apart. Not universally expected, but meaningfully better than naively create-on-demand.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Container pool (pre-warming) | Cold start latency for `docker create + start` is typically 1–3 seconds for a fresh container image. Pre-warming 2 containers/language at server start means the first user gets sub-second sandbox allocation. Research confirms pre-warmed pools achieve sub-second latency vs 1–3s cold start. | MEDIUM | Pool replenishment: when a container is claimed from the pool, immediately start creating a replacement. Pool size configurable via `SANDBOX_POOL_SIZE` env var. Pool managed in `SandboxManager`. |
| Persistent bash session per container (not fresh exec per run) | Users can run `cd /app && node index.js`, then later run `ls` and still be in `/app`. A fresh exec per command loses working directory, environment variables, and process state. | HIGH | `container.exec` with `Cmd: ['/bin/bash']`, `Tty: true`, `AttachStdin: true` — persistent stream kept open. Commands typed by user go to `stdin`. This is the architecture used by Replit's interactive terminal. |
| Language detection driving the correct runtime | Users should not need to specify `node` vs `python3` — the Run button detects from file extension. JS/TS/MJS → `node` (or `tsx` for `.ts`); `.py` → `python3`. | LOW | File extension check on the currently active editor file. Emit to server; server maps to container image and run command. |
| File sync (putArchive) before execution, not bind mount | Using a bind mount leaks the host filesystem structure into the container. `putArchive` with a tar stream means only the project files go into the container, keeping isolation clean. | MEDIUM | Build tar stream from `Y.Map<Y.Text>` (`files` key in Y.Doc). `container.putArchive(tarStream, { path: '/workspace' })`. Container must be running before `putArchive` is called — this is a known constraint. |
| Idle timeout with pool return, not container destruction | Instead of destroying a container after 15 minutes of idle, return it to the pool in a cleaned state (stop any running processes, reset `/workspace`). This amortizes container startup cost over sessions. | HIGH | Track last activity timestamp per container. After 15-min idle, run cleanup exec (kill all user processes, rm -rf /workspace/*), then return to pool or destroy based on pool saturation. |
| Hard resource limits exposed to users | 256MB/0.5 CPU/100 PIDs/30s exec limit displayed in the status bar or on first run. Users understand why a script was killed; they can optimize. Most competitors have opaque limits. | LOW | Display limits in the terminal status bar as a tooltip or on-hover annotation. No extra server work — limits are set at container creation time. |
| Standalone /sandbox-test page | Allows Dev 2 to iterate on the entire execution pipeline without needing Dev 1's Monaco editor or Dev 3's AI system. Significantly reduces integration coupling during development. | LOW | Single HTML page (`/sandbox-test` route) with a minimal xterm.js instance, a hardcoded textarea for code input, and a Run button. No React build dependency. |

---

## Anti-Features

Features to explicitly NOT build in this milestone. Each has been requested in analogous platforms and creates scope or complexity problems.

| Anti-Feature | Why Requested | Why to Avoid | What to Do Instead |
|--------------|---------------|--------------|-------------------|
| Per-project package installation (`npm install` on demand) | Replit supports installing arbitrary packages during a session | Requires a writable, cached package layer per container, complicates image management, and risks container bloat or network timeouts mid-session. Significantly increases complexity beyond scope. | Pre-install common packages in the sandbox image (`typescript`, `tsx`, `nodemon`, `numpy`, `requests`). Defer arbitrary install support to v2. |
| Shared filesystem between containers | Seems natural for a multi-user session | Docker containers have isolated filesystems by design. Sharing a writable filesystem across multiple containers requires NFS, bind mounts, or a volume driver — all of which introduce race conditions and complexity. | Use Y.js as the source of truth for file content. Each container gets a fresh copy via `putArchive` at run time. |
| Browser-native execution (WebContainers) | StackBlitz uses it; no server needed | iTECify's stack is locked to Docker/dockerode server-side execution. WebContainers require Chromium-specific COOP/COEP headers and would bypass all the Docker isolation guarantees. Tech stack is non-negotiable. | Server-side Docker. Accept that offline execution is not a use case. |
| Multiple simultaneous Run executions per session | Power users want to run tests in parallel | With a single bash session per container, concurrent runs would interleave output unpredictably. Managing multiple exec streams per terminal session adds significant complexity in output demultiplexing. | Single execution at a time per container. Disable the Run button while a process is running. Display "process already running" if the user tries. |
| Snapshot / restore container state between runs | Nice for build caches | Requires Docker commit + tag operations, significant disk space, and a snapshot management system. Far exceeds scope. | `/workspace` is reset on container reuse. Containers are ephemeral by design. |
| Container networking / external HTTP access | Users want to run servers and test via browser | Network access in sandboxes requires port-forwarding infrastructure, CORS policies, and security scrutiny (SSRF risk). Not in scope for execution engine v1. | Defer to v2. Log a note in the terminal if a user tries to bind to a port. |
| Persistent container between user sessions (saved state) | Users want to resume | Requires container serialization and restart logic, conflicts with idle cleanup, and complicates pool management. | Persist source files via Y.js/Hocuspocus. Container state is always reconstructed from file content on next run. |

---

## UX Behavior Details

Grounded in observed behavior on CodeSandbox, Replit, and Gitpod. These are what users actually experience — deviating from them causes UX debt.

### Container Creation Feedback

- User clicks "Run" on a cold project (no pre-warmed container available).
- Immediately: Run button disabled, terminal shows `Allocating sandbox...` (written to xterm.js).
- Within 1–3 seconds (cold) or <500ms (pool hit): terminal shows `Sandbox ready.` and bash prompt appears.
- Status bar dot transitions: grey (stopped) → yellow (creating) → green (running).
- If creation fails: status dot goes red, terminal shows `Failed to start sandbox: [error message]`. Run button re-enables.

### Code Execution Flow (Run Button)

1. Run button clicked.
2. Client reads active file from Y.Doc `files` map.
3. Client detects language from file extension.
4. Client emits `run:start` (or equivalent) to Socket.io server with `{ projectId, fileName, language }`.
5. Server: if no container allocated, pull one from pool (or create). Transition status to `'creating'` if needed.
6. Server: `putArchive` — write files from Y.Doc snapshot as tar to `/workspace` in container.
7. Server: `container.exec` with `Cmd: ['node', 'index.js']` (or `tsx`, `python3`, etc.).
8. Server: stream stdout/stderr to `terminal:output` events in real time.
9. On process exit: emit final `terminal:output` with exit code message, transition status to `'idle'`.
10. Client: re-enable Run button.

Note: Steps 5–6 must be sequential. `putArchive` fails if the container is not running. This is a documented dockerode constraint.

### Execution Streaming

- Emit each chunk of output immediately as it arrives from the Docker exec stream. Do not buffer.
- Prefix stderr with an ANSI red escape so users can visually distinguish errors without searching.
- Truncate output at a reasonable limit (~100KB) to prevent xterm.js from receiving unbounded data. Emit `[output truncated]` at the limit.
- Flush output to Socket.io at the chunk level, not line level. Line buffering introduces perceptible lag on fast-printing programs.

### Error Display

- Execution errors (non-zero exit code): emit the exit code as the final terminal line, keep status as `'idle'` (container still alive).
- Container creation errors: status becomes `'error'`, terminal shows the error. Run button re-enables.
- Timeout (30s): kill the exec process, write `[Execution timed out after 30s]` to terminal in ANSI yellow, transition status to `'idle'`.
- OOMKilled (exit code 137): container receives SIGKILL from cgroup; exec stream closes. Detect via `exitCode === 137`, write `[Process killed: memory limit exceeded (256MB)]` to terminal.

### Terminal Interaction (Bidirectional)

- xterm.js `onData` callback fires on every keypress. Emit each keypress via Socket.io `terminal:input` event.
- Server writes received data directly to the bash session stdin stream.
- Do NOT batch or debounce input — users expect immediate character echo from the bash PTY.
- Handle Ctrl+C correctly: `\x03` sent via `terminal:input` → written to stdin → bash sends SIGINT to foreground process.
- Handle terminal resize: `terminal.onResize` → emit `terminal:resize` with `{ cols, rows }` → server calls `exec.resize({ h: rows, w: cols })`.

---

## Feature Dependencies (Sandbox-Specific)

```
[Container Pool (pre-warming)]
    └──requires──> [SandboxManager: create/start/destroy lifecycle]
    └──produces──> [sub-500ms sandbox allocation on pool hit]

[Bidirectional Terminal]
    └──requires──> [SandboxManager: running container]
    └──requires──> [dockerode exec with Tty:true, AttachStdin:true]
    └──requires──> [Socket.io event server port 3002]
    └──requires──> [xterm.js Terminal component in React]
    └──consumes──> [socket-events.ts: terminal:output, terminal:input]

[Run Button]
    └──requires──> [SandboxManager: running container]
    └──requires──> [putArchive file sync (tar-stream)]
    └──requires──> [dockerode exec: language-mapped Cmd]
    └──requires──> [Bidirectional Terminal] (output goes to xterm.js)
    └──consumes──> [socket-events.ts: sandbox:status]

[Standalone Test Page (/sandbox-test)]
    └──requires──> [Socket.io event server port 3002]
    └──requires──> [xterm.js loaded from CDN or static build]
    └──isolates──> [Monaco editor, Hocuspocus, Y.js] (not needed for test page)

[Idle Timeout + Pool Return]
    └──requires──> [Container Pool]
    └──requires──> [SandboxManager: exec for workspace cleanup]
    └──configures──> [SANDBOX_POOL_SIZE env var]
```

### Dependency Notes

- `putArchive` requires the container to be in running state. Container must be started before file sync begins.
- The persistent bash session (`exec` with `Tty: true, AttachStdin: true`) and the one-shot code execution (`exec` with `Tty: false`) are two different `exec` instances on the same container. The bash session handles user input; the code execution exec handles Run button output. They can coexist.
- `sandbox:status` events (from `socket-events.ts`) are the contract between server and client for all container state transitions. All UX feedback must derive from these events — no client-side polling.
- `terminal:output` and `terminal:input` are the only events the xterm.js component reads/writes. No other Socket.io events should touch the terminal DOM directly.

---

## Complexity Notes: Container Pool vs Create-on-Demand

| Approach | Cold Start Latency | Complexity | Risk |
|----------|-------------------|------------|------|
| Create-on-demand | 1–3s per first run (image already pulled) | LOW | Simple to implement and debug; straightforward cleanup |
| Pool (pre-warm 2 per language) | <500ms on pool hit | MEDIUM | Pool replenishment logic, leak if pool containers crash, state cleanup before reuse |
| Pool with idle timeout cleanup | <500ms on pool hit; no resource leak | MEDIUM-HIGH | Workspace reset exec must reliably kill all user processes; hard to test |

**Recommendation:** Implement pool because it is already in the spec and the latency improvement is user-perceptible (1–3s vs <500ms is the difference between "instant" and "noticeable pause"). However, the pool adds three failure modes that create-on-demand does not have: pool exhaustion (all containers in use), pool container crash (container dies while in pool), and dirty pool return (user process still running at cleanup time). Each needs an explicit error path.

Pool implementation order: start with create-on-demand as the fallback path, then layer the pool on top so the fallback always exists.

---

## Socket.io Contract Mapping

The existing `socket-events.ts` contract covers sandbox execution. Mapping of features to events:

| Feature | Socket Event | Direction | Notes |
|---------|-------------|-----------|-------|
| Container status updates | `sandbox:status(projectId, SandboxStatus)` | Server → Client | Drives all status bar UI and button enable/disable |
| Terminal output (stdout + stderr) | `terminal:output(data: string)` | Server → Client | Raw string; ANSI codes preserved; written directly to xterm.js |
| User keyboard input | `terminal:input(data: string)` | Client → Server | Each keypress immediately; never debounced |
| AI status (parallel feature) | `ai:status` | Server → Client | Not needed for sandbox execution; already defined |
| Run execution trigger | Not yet in schema | Client → Server | Needs addition: suggest `sandbox:run(projectId, fileName, language)` |
| Terminal resize | Not yet in schema | Client → Server | Needs addition: suggest `terminal:resize(cols: number, rows: number)` |

Two events are missing from the current `socket-events.ts` and will need to be added: `sandbox:run` (trigger execution) and `terminal:resize` (PTY resize). These should be added to `ClientToServerEvents` in `packages/shared/src/socket-events.ts` before implementation begins.

---

## MVP for This Milestone

Ship all of these to consider the sandbox execution engine complete:

- [ ] `SandboxManager` class: `create`, `start`, `exec`, `destroy`, lifecycle methods via dockerode
- [ ] Container pool: pre-warm 2 containers per language on server start, `SANDBOX_POOL_SIZE` configurable
- [ ] File sync: `putArchive` via tar-stream to `/workspace` before each execution
- [ ] One-shot code execution with `executeWithTimeout` (30s `AbortController`), stdout/stderr streaming
- [ ] Persistent bash session per container: bidirectional stdin/stdout for interactive terminal
- [ ] xterm.js `Terminal` React component: VS Dark theme, fit addon, web-links addon, status bar
- [ ] Run button: language detection (JS/TS/MJS → `tsx`/`node`, `.py` → `python3`), file sync + exec flow
- [ ] Idle timeout: 15-min timer per container, workspace cleanup, pool return or destroy
- [ ] `sandbox:status` emitted on all state transitions (creating, running, idle, stopped, error)
- [ ] Standalone `/sandbox-test` page: full pipeline without React/Monaco dependency

Defer to later:
- Per-project `npm install` (requires writable package layer, not in scope)
- Network access / port forwarding (security surface, not in scope)
- Multi-execution concurrency (single exec per container is correct for v1)

---

## Competitor Feature Analysis (Execution-Specific)

| Feature | Replit | CodeSandbox | Gitpod | iTECify Target |
|---------|--------|-------------|--------|----------------|
| Container creation feedback | Spinner + "Starting Repl" message | "Loading..." + progress bar | "Starting workspace" step list | `sandbox:status` → status bar + terminal message |
| Execution streaming | Real-time, line by line | Real-time | Real-time (server output) | Chunk-level (not line-buffered) |
| Stderr differentiation | Red text in console | Red in console panel | Standard terminal (TTY colors) | ANSI red prefix on stderr chunks |
| Idle timeout | Container hibernates, visible re-start | Sandbox sleeps (varies by plan) | 30 min default, up to 24h | 15 min hard, configurable via `SANDBOX_POOL_SIZE` |
| Terminal interactivity | Full bash, persistent | Full bash via microVM | Full VS Code terminal | Persistent bash session per container via dockerode exec |
| Terminal resize | Yes | Yes | Yes | Yes (via `exec.resize`) |
| Cold start latency | 1–5s (container boot) | <1s (pool/snapshot) | 10–30s (full workspace) | <500ms (pool hit), 1–3s (cold) |
| Resource limits | Opaque (varies by plan) | Firecracker microVM configurable | Configurable org policies | Hard: 256MB, 0.5 CPU, 100 PIDs, 30s exec |

---

## Sources

- [Gitpod — Workspace Lifecycle](https://www.gitpod.io/docs/configure/workspaces/workspace-lifecycle) — idle timeout behavior, accessed 2026-03-28 (HIGH confidence)
- [dockerode issue #534 — exec stream doesn't emit end event](https://github.com/apocas/dockerode/issues/534) — known pitfall, community-verified (HIGH confidence)
- [dockerode issue #535 — putArchive unexpected EOF](https://github.com/apocas/dockerode/issues/535) — tar-stream constraint, community-verified (HIGH confidence)
- [dockerode issue #522 — putArchive before starting container](https://github.com/apocas/dockerode/issues/522) — ordering constraint verified (HIGH confidence)
- [dockerode examples/exec_running_container.js](https://github.com/apocas/dockerode/blob/master/examples/exec_running_container.js) — official exec + demuxStream pattern (HIGH confidence)
- [Agent Sandbox: Pre-Warming Pool — pacoxu.wordpress.com](https://pacoxu.wordpress.com/2025/12/02/agent-sandbox-pre-warming-pool-makes-secure-containers-cold-start-lightning-fast/) — pre-warm pool achieves sub-second latency, December 2025 (MEDIUM confidence)
- [xterm.js — @xterm/addon-fit documentation](https://xtermjs.org/) — resize/fit addon behavior (HIGH confidence)
- [WebContainers interactivity tutorial](https://webcontainers.io/tutorial/7-add-interactivity) — bidirectional terminal pattern reference (MEDIUM confidence)
- [Noxterm: ephemeral container isolation, Medium 2025](https://medium.com/@nonos/noxterm-rethinking-terminal-access-through-ephemeral-container-isolation-3579d01980b1) — 2025 production terminal architecture patterns (MEDIUM confidence)
- [Docker container exit codes — exit 137 = OOMKilled](https://komodor.com/learn/how-to-fix-oomkilled-exit-code-137/) — OOM detection pattern (HIGH confidence)
- [Zombie processes and PID 1 in containers — DEV Community](https://dev.to/shailendra_verma/when-containers-kill-nodes-understanding-zombie-processes-and-pid-1-3o7f) — process cleanup pitfall (MEDIUM confidence)
- [Docker exec docs — Tty, AttachStdin options](https://docs.docker.com/reference/cli/docker/container/exec/) — interactive exec configuration (HIGH confidence)

---
*Feature research for: iTECify v1.1 Sandbox Execution Engine*
*Researched: 2026-03-28*
