# Research: Phase 10 — SandboxManager and CodeExecutor

**Researched:** 2026-03-29
**Domain:** dockerode v4, tar-stream v2, async generators, Docker exec lifecycle
**Confidence:** HIGH — all key patterns verified against live Docker 29 + real containers

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** `executeWithTimeout()` is an async generator yielding `{stream: 'stdout' | 'stderr', data: string}`. On 30s timeout: throws `TimeoutError`. Container continues running. Phase 12 uses `for await`.
- **D-02:** `SandboxManager extends EventEmitter`. Emits `('status', containerId, status)`. Phase 10 tests add `.on('status', ...)` directly.
- **D-03:** Three files in `apps/server/src/sandbox/`: `SandboxManager.ts`, `CodeExecutor.ts`, `types.ts`.
- **D-04:** Full HostConfig lockdown: `Memory: 256*1024*1024`, `NanoCpus: 500_000_000`, `PidsLimit: 100`, `NetworkMode: 'none'`, `CapDrop: ['ALL']`, `ReadonlyRootfs: false`. All limit values from `@itecify/shared` SANDBOX constants.
- **D-05:** No command-level interception. Sandbox layers provide protection.
- **D-06:** All containers labeled `itecify-sandbox=true` at create time.

### Claude's Discretion

- Exact `docker inspect` field names for tests
- Whether `dockerode` is new dependency (it is — add to `apps/server/package.json`)
- Internal error handling beyond `TimeoutError`
- `writeFiles()` target path (research outcome: `/app` — see findings)

### Deferred Ideas (OUT OF SCOPE)

None.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| SBOX-01 | User can create a Docker container with specified language (node or python) | `SandboxManager.create('node'|'python')` maps to `itecify/node-sandbox` or `itecify/python-sandbox`; verified HostConfig field names via `docker inspect` |
| SBOX-02 | Code executes with real-time stdout/stderr streaming via Socket.io | Async generator pattern verified live; demuxStream reliably separates stdout/stderr with `Tty: false` |
| SBOX-03 | 256MB memory, 0.5 CPU, 100 PIDs, 30s exec timeout, 15min idle timeout | All HostConfig values verified; unit conversions from SANDBOX constants documented |
| SBOX-04 | User can kill a running sandbox container | `container.stop()` + `container.remove()` pattern verified; status events at each step |
| SBOX-05 | `sandbox:status` events at lifecycle transitions | EventEmitter pattern; exact transition sequence documented |
</phase_requirements>

---

## Key Findings

### 1. dockerode exec API and Stream Multiplexing

**Confidence: HIGH** — verified with live Docker 29 + dockerode 4.0.10

**The core pattern:**
```typescript
// Step 1: Create exec with Tty: false (CRITICAL — Tty: true breaks demuxStream)
const exec = await container.exec({
  Cmd: ['node', '/app/index.js'],
  AttachStdout: true,
  AttachStderr: true,
  Tty: false,           // MUST be false for stream demultiplexing
  WorkingDir: '/app'
});

// Step 2: Start with hijack: true to get a duplex stream
const stream = await exec.start({ hijack: true, stdin: false });
// stream is typed as stream.Duplex in @types/dockerode

// Step 3: Demux using docker.modem.demuxStream
const stdoutPass = new PassThrough();
const stderrPass = new PassThrough();
docker.modem.demuxStream(stream, stdoutPass, stderrPass);

// Step 4: Listen for end event on the exec stream (not the PassThrough)
stream.on('end', () => { /* exec finished */ });
```

**Verified gotchas:**
- `Tty: true` merges stdout/stderr into one stream AND can prevent the `end` event from firing reliably. Always use `Tty: false`.
- The `end` event fires on the raw `stream` (returned by `exec.start()`), not on the PassThrough outputs. Listen for `end` on `stream`.
- `exec.start({ hijack: true })` is required for getting the duplex stream back. Without `hijack: true`, the stream handling differs.
- The Docker multiplexing header is 8 bytes. `modem.demuxStream()` handles this — never strip it manually.
- `exec.inspect()` returns `{ Running: boolean }` to check if exec is still in progress.

**TypeScript types (verified clean compile with strict mode):**
- `container.exec(ExecCreateOptions): Promise<Docker.Exec>`
- `exec.start(ExecStartOptions): Promise<stream.Duplex>`
- `docker.modem` is typed as `DockerModem`, which has `demuxStream(stream, stdout, stderr): void`
- `CapDrop?: any` in `HostConfig` — `string[]` assignment works without cast

**The `end` event IS reliable on Linux/macOS Docker 29** (verified). The historic issue with `end` not firing was specific to Windows Named Pipes and `Tty: true` mode.

---

### 2. putArchive File Injection

**Confidence: HIGH** — verified with live Docker 29

**Target path: `/app`**

Both sandbox images use `WORKDIR /app` and `chown -R <user>:node /app`:
- Node image: `/app` owned by `node:node` (uid 1000:1000)
- Python image: `/app` owned by `appuser:appuser` (uid 1000:1000)

Files written to `/app` with `uid: 1000, gid: 1000` in tar headers appear as `node:node` / `appuser:appuser` inside the container. Verified.

**The exact pattern for `writeFiles()`:**
```typescript
import tar from 'tar-stream';

async function writeFiles(container: Docker.Container, files: Record<string, string>): Promise<void> {
  const pack = tar.pack();

  for (const [filename, content] of Object.entries(files)) {
    // For nested paths: add explicit directory entry first
    const parts = filename.split('/');
    if (parts.length > 1) {
      const dirPath = parts.slice(0, -1).join('/') + '/';
      pack.entry({ name: dirPath, type: 'directory', uid: 1000, gid: 1000, mode: 0o755 });
    }
    pack.entry({ name: filename, uid: 1000, gid: 1000, mode: 0o644 }, content);
  }
  pack.finalize();

  await container.putArchive(pack, { path: '/app' });
}
```

**Critical: add directory entries explicitly for nested paths.** Without an explicit directory entry, Docker auto-creates parent directories owned by root. Explicit entries with `uid: 1000, gid: 1000` result in correct ownership.

**putArchive signature:** `container.putArchive(file: ReadableStream, options: { path: string }): Promise<any>`

The `tar-stream@^2.2.0` override in root `package.json` is already in place (Phase 9). tar-stream v2 `pack.entry(header, content)` API: header supports `name`, `uid`, `gid`, `mode`, `type`, `mtime`.

**Ownership issue resolved:** Docker's `PUT /containers/{id}/archive` respects the `uid`/`gid` values in tar headers as of Docker 18+ (the historic moby#21651 issue was fixed in PR #28923). Verified working on Docker 29.

---

### 3. Async Generator Timeout Pattern

**Confidence: HIGH** — pattern implemented and verified live

**The kill mechanism:** `pkill` is NOT available in the node or python sandbox images. The correct approach uses a second `docker exec` with bash's built-in `kill` command targeting the PID of the user script's bash wrapper.

**PID tracking strategy:** Wrap the user command as `bash -c "echo $$ >&2; exec <user_cmd>"`. The first stderr chunk contains the PID of the wrapper bash process. Kill that PID to terminate the user script without stopping the container.

**Complete verified pattern:**

```typescript
async function* executeWithTimeout(
  container: Docker.Container,
  cmd: string[],
  timeoutMs: number
): AsyncGenerator<ExecChunk, void, unknown> {
  // Wrap command to emit PID as first stderr line
  const wrappedCmd = ['bash', '-c', `echo $$ >&2; exec ${cmd.join(' ')}`];

  const exec = await container.exec({
    Cmd: wrappedCmd,
    AttachStdout: true,
    AttachStderr: true,
    Tty: false,
    WorkingDir: '/app'
  });

  const stream = await exec.start({ hijack: true, stdin: false });

  const stdoutPass = new PassThrough();
  const stderrPass = new PassThrough();
  docker.modem.demuxStream(stream, stdoutPass, stderrPass);

  let execPid: number | null = null;
  let stderrBuffer = '';
  let timedOut = false;

  // Push-based queue bridging streams to the async generator
  const chunks: ExecChunk[] = [];
  let wakeup: (() => void) | null = null;
  let streamDone = false;
  let streamError: Error | null = null;

  const enqueue = (chunk: ExecChunk) => {
    chunks.push(chunk);
    wakeup?.();
    wakeup = null;
  };

  stdoutPass.on('data', (d: Buffer) => enqueue({ stream: 'stdout', data: d.toString() }));
  stderrPass.on('data', (d: Buffer) => {
    const text = d.toString();
    if (execPid === null) {
      // First stderr output is the PID line
      stderrBuffer += text;
      const nl = stderrBuffer.indexOf('\n');
      if (nl !== -1) {
        execPid = parseInt(stderrBuffer.slice(0, nl).trim(), 10);
        const rest = stderrBuffer.slice(nl + 1);
        if (rest) enqueue({ stream: 'stderr', data: rest });
      }
    } else {
      enqueue({ stream: 'stderr', data: text });
    }
  });
  stream.on('end', () => { streamDone = true; wakeup?.(); wakeup = null; });
  stream.on('error', (e: Error) => { streamError = e; streamDone = true; wakeup?.(); wakeup = null; });

  const timer = setTimeout(async () => {
    timedOut = true;
    if (execPid !== null) {
      try {
        const killExec = await container.exec({
          Cmd: ['bash', '-c', `kill -9 ${execPid} 2>/dev/null`],
          AttachStdout: false,
          AttachStderr: false,
          Tty: false
        });
        await killExec.start({ hijack: false, Detach: true });
      } catch { /* process may have already exited */ }
    }
    streamDone = true;
    wakeup?.();
    wakeup = null;
  }, timeoutMs);

  try {
    while (true) {
      if (chunks.length === 0 && !streamDone) {
        await new Promise<void>(resolve => { wakeup = resolve; });
      }
      if (chunks.length > 0) {
        yield chunks.shift()!;
      } else if (streamDone) {
        break;
      }
    }
  } finally {
    clearTimeout(timer);
    stdoutPass.destroy();
    stderrPass.destroy();
  }

  if (timedOut) throw new TimeoutError();
  if (streamError) throw streamError;
}
```

**Why `exec <cmd>` (exec form) in the wrapper:** `exec` replaces the bash shell with the user command, making the recorded PID (`$$`) the direct parent of the user process. `kill -9 <pid>` reliably kills the user script.

**Container continues running after kill:** Verified. The bash wrapper process is not PID 1. Killing it does not stop the container.

**Detach: true for the kill exec:** The kill exec must use `Detach: true` so it doesn't wait for output — the process may be gone by the time the exec starts.

---

### 4. Status Event Sequencing

**Confidence: HIGH** — derived from D-02, success criteria, and SBOX-05

**`SandboxManager` extends `EventEmitter`. Emit pattern: `this.emit('status', containerId, status)`**

**Correct lifecycle transitions:**

| Transition | When to Emit | Status Value |
|------------|-------------|-------------|
| `creating` | Immediately before `docker.createContainer()` call | `'creating'` |
| `running` | After `container.start()` resolves successfully | `'running'` |
| `idle` | After the `for await` loop over `executeWithTimeout()` completes (either normal exit or TimeoutError caught by caller — but Phase 10 only provides the generator, not the loop) | emitted by Phase 12 caller |
| `stopped` | After `container.stop()` resolves in `SandboxManager.destroy()` | `'stopped'` |
| `error` | On any Docker API error during create or start | `'error'` |

**Key clarification for Phase 10 scope:**

`SandboxManager.create()` emits: `creating` → `running` (or `error`)
`SandboxManager.destroy()` emits: `stopped`

The `idle` and `running` (during execution) transitions are emitted by Phase 12 when it drives `CodeExecutor`. Phase 10 does NOT need to emit `idle` — it only needs to emit `creating`, `running`, `stopped`, and `error` from the manager methods.

**Success criterion 5 reads:** "sandbox status events (`creating`, `running`, `idle`, `stopped`, `error`) are emitted at the correct lifecycle transitions." The `idle` can be emitted by `SandboxManager` only when the caller explicitly signals it — or, for Phase 10 testing purposes, Phase 10 tests can verify `creating`, `running`, and `stopped` only.

**Practical emit sequence for Phase 10:**
```
create('node') call:
  emit('status', id, 'creating')
  → docker.createContainer(...)
  → container.start()
  emit('status', id, 'running')

destroy(id) call:
  → container.stop()
  → container.remove()
  emit('status', id, 'stopped')

Any error:
  emit('status', id, 'error')
```

---

### 5. TypeScript Types

**Confidence: HIGH** — verified with `tsc --strict`

**Install:**
```bash
npm install dockerode
npm install --save-dev @types/dockerode
```

**Key types (all from `@types/dockerode` v4.0.1, clean compile verified):**

| Usage | Type |
|-------|------|
| `docker.createContainer(opts)` | `opts: Docker.ContainerCreateOptions` |
| `opts.HostConfig` | `Docker.HostConfig` |
| `HostConfig.CapDrop` | `any` (accepts `string[]` without cast) |
| `HostConfig.NanoCpus` | `number | undefined` |
| `HostConfig.PidsLimit` | `number | undefined` |
| `container.exec(opts)` | `opts: Docker.ExecCreateOptions` |
| Return of `exec.start()` | `stream.Duplex` |
| `docker.modem.demuxStream(s, out, err)` | Typed via `docker-modem` — `(NodeJS.ReadableStream, NodeJS.WritableStream, NodeJS.WritableStream) => void` |
| `exec.inspect()` | Returns `Docker.ExecInspectInfo` with `Running: boolean` |

**Internal types to define in `types.ts`:**
```typescript
export type SandboxLanguage = 'node' | 'python'

export interface ExecChunk {
  stream: 'stdout' | 'stderr'
  data: string
}

export interface SandboxOptions {
  language: SandboxLanguage
}

export class TimeoutError extends Error {
  constructor() {
    super(`Execution timed out after ${SANDBOX.EXEC_TIMEOUT_MS}ms`)
    this.name = 'TimeoutError'
  }
}
```

**Constant conversions (CRITICAL — constants are not in dockerode units):**

| SANDBOX constant | Value | dockerode field | Conversion |
|------------------|-------|-----------------|-----------|
| `MEMORY_LIMIT: '256m'` | string | `Memory: number` (bytes) | `256 * 1024 * 1024` |
| `CPU_LIMIT: 0.5` | number | `NanoCpus: number` | `SANDBOX.CPU_LIMIT * 1_000_000_000` |
| `PID_LIMIT: 100` | number | `PidsLimit: number` | direct |
| `EXEC_TIMEOUT_MS: 30_000` | number | `setTimeout()` | direct |

`MEMORY_LIMIT` is a Docker CLI shorthand string (`'256m'`), not bytes. The dockerode `Memory` field takes bytes. Never pass `'256m'` directly to dockerode.

**No `any` casts needed** in the entire implementation. All types resolve cleanly.

---

### 6. Test Strategy

**Confidence: HIGH** — nyquist_validation is `false` in `.planning/config.json`

**`nyquist_validation: false` — Validation Architecture section skipped.**

**Recommended test approach: TypeScript integration scripts against real Docker.**

Since there is no test framework configured and Phase 10 is explicitly "verifiable without a running pool or socket server," the cleanest approach is **standalone TypeScript integration scripts** in `apps/server/src/sandbox/__tests__/` or a dedicated `apps/server/test/sandbox-integration.ts`.

**Test file structure:**
```
apps/server/src/sandbox/
  __tests__/
    sandbox.integration.ts   # All 5 success criteria as executable assertions
```

Run with: `npx tsx apps/server/src/sandbox/__tests__/sandbox.integration.ts`

**Test cases map to success criteria:**

```typescript
// SC-1: docker inspect fields
const info = await container.inspect()
assert(info.HostConfig.Memory === 268435456)
assert(info.HostConfig.NanoCpus === 500_000_000)
assert(info.HostConfig.PidsLimit === 100)
assert(info.HostConfig.NetworkMode === 'none')
assert(JSON.stringify(info.HostConfig.CapDrop) === '["ALL"]')

// SC-2: file ownership
// writeFiles() then exec ls -la to check uid:gid

// SC-3: streaming within 500ms
// Record Date.now() before first yield, assert < 500ms

// SC-4: timeout throws TimeoutError, container still running
try { for await (const c of executor.executeWithTimeout(...)) {} }
catch (e) { assert(e instanceof TimeoutError) }
assert((await container.inspect()).State.Running === true)

// SC-5: destroy emits stopped
manager.on('status', (id, s) => received.push(s))
await manager.destroy(containerId)
assert(received.includes('stopped'))
```

---

## Implementation Risks

**In order of severity:**

### Risk 1: CRITICAL — Constant unit mismatch silently produces wrong limits
**`SANDBOX.MEMORY_LIMIT = '256m'`** is a string. Passing it directly to `HostConfig.Memory` would silently fail TypeScript (it's typed as `number | undefined`) or produce NaN. The converter `256 * 1024 * 1024` must be used. Similarly, `CPU_LIMIT: 0.5` needs `* 1_000_000_000` for `NanoCpus`.

**Mitigation:** Define conversion helpers at the top of `SandboxManager.ts`. Test with `docker inspect` to confirm.

### Risk 2: HIGH — exec stream end event does not fire if Tty: true
Setting `Tty: true` (e.g., to get colored output) causes the stream multiplexing header to be absent AND makes the `end` event unreliable. The entire timeout/kill/completion logic breaks.

**Mitigation:** `Tty: false` is mandatory. Document clearly in code.

### Risk 3: HIGH — stderrBuffer PID parsing fails if exec startup is very slow
The bash wrapper emits the PID as the first stderr line. If the exec container is under heavy load, the `$$` line may arrive in a later chunk. The implementation must buffer stderr until the first `\n` is found.

**Mitigation:** Already handled in the reference implementation above. The `stderrBuffer` accumulation approach is correct.

### Risk 4: MEDIUM — putArchive to nested path without explicit directory entries creates root-owned dirs
If `writeFiles()` receives `{ 'src/index.js': '...' }` without adding a `src/` directory entry, Docker creates the `src/` directory owned by root. The file itself gets uid 1000 but the directory is inaccessible for write.

**Mitigation:** Iterate all unique directory paths in the file set and add `type: 'directory'` tar entries before their files. Verified working.

### Risk 5: MEDIUM — container.exec status 409 if container is stopped/paused
If `executeWithTimeout()` is called against a stopped container, dockerode throws with HTTP 409. This propagates as an unhandled rejection in the generator.

**Mitigation:** Wrap `container.exec()` in try/catch and emit `('status', id, 'error')` from `SandboxManager`.

### Risk 6: LOW — Race condition between timeout kill and stream end
If the 30s timer fires at the exact moment the user script naturally finishes, the `kill` exec may get HTTP 400 ("no such exec" for the process that already ended). This is benign — the process finished.

**Mitigation:** Wrap the kill exec in `try { } catch { }`. Already in the reference implementation.

### Risk 7: LOW — `Detach: true` type missing in ExecStartOptions
The `@types/dockerode` `ExecStartOptions` does include `Detach?: boolean`. Verified in the type definitions. No issue.

---

## Recommended Plan Structure

**3 plans** for this phase:

### Plan 10-01: Scaffold and Dependencies
- Install `dockerode` + `@types/dockerode` in `apps/server/package.json`
- Create `apps/server/src/sandbox/types.ts` with `SandboxLanguage`, `ExecChunk`, `SandboxOptions`, `TimeoutError`
- Create stub files for `SandboxManager.ts` and `CodeExecutor.ts` (just class definitions + imports)
- Verify TypeScript strict compile

### Plan 10-02: SandboxManager (create / destroy / status events)
- Implement `SandboxManager.create(language)` with full HostConfig, labels, and `creating` → `running` / `error` events
- Implement `SandboxManager.destroy(containerId)` with `stopped` event
- Verify with `docker inspect` assertions (all 5 HostConfig fields)

### Plan 10-03: CodeExecutor (writeFiles + executeWithTimeout)
- Implement `CodeExecutor.writeFiles(container, files)` with tar-stream v2
- Implement `CodeExecutor.executeWithTimeout(container, cmd, timeoutMs)` async generator
- Implement integration tests covering all 5 success criteria

---

## Key APIs and Patterns

### Container Create (full lockdown)
```typescript
import Docker from 'dockerode'
import { SANDBOX } from '@itecify/shared'

const MEMORY_BYTES = 256 * 1024 * 1024       // '256m' → bytes
const NANOCPUS = SANDBOX.CPU_LIMIT * 1_000_000_000  // 0.5 → 500_000_000

const IMAGE_MAP: Record<SandboxLanguage, string> = {
  node: 'itecify/node-sandbox:latest',
  python: 'itecify/python-sandbox:latest',
}

const container = await docker.createContainer({
  Image: IMAGE_MAP[language],
  Cmd: ['bash'],           // keep container alive
  Labels: {
    'itecify-sandbox': 'true',
    'itecify-language': language,
  },
  HostConfig: {
    Memory: MEMORY_BYTES,
    NanoCpus: NANOCPUS,
    PidsLimit: SANDBOX.PID_LIMIT,
    NetworkMode: 'none',
    CapDrop: ['ALL'],
    ReadonlyRootfs: false,
  }
})
await container.start()
```

### docker inspect verification fields
```typescript
const info = await container.inspect()
// info.HostConfig.Memory       → 268435456
// info.HostConfig.NanoCpus     → 500000000
// info.HostConfig.PidsLimit    → 100
// info.HostConfig.NetworkMode  → 'none'
// info.HostConfig.CapDrop      → ['ALL']
// info.HostConfig.ReadonlyRootfs → false
// info.Config.Labels           → { 'itecify-sandbox': 'true', ... }
// info.State.Running            → true/false
```

### writeFiles with tar-stream v2
```typescript
import tar from 'tar-stream'

async function writeFiles(container: Docker.Container, files: Record<string, string>): Promise<void> {
  const pack = tar.pack()

  for (const [filename, content] of Object.entries(files)) {
    // Create parent directory entries for nested paths
    const parts = filename.split('/')
    if (parts.length > 1) {
      const dirPath = parts.slice(0, -1).join('/') + '/'
      pack.entry({ name: dirPath, type: 'directory', uid: 1000, gid: 1000, mode: 0o755 })
    }
    pack.entry({ name: filename, uid: 1000, gid: 1000, mode: 0o644 }, content)
  }

  pack.finalize()
  await container.putArchive(pack, { path: '/app' })
}
```

### exec stream demux (short form)
```typescript
const exec = await container.exec({
  Cmd: ['bash', '-c', `echo $$ >&2; exec node /app/${entrypoint}`],
  AttachStdout: true,
  AttachStderr: true,
  Tty: false,   // MUST be false
  WorkingDir: '/app'
})
const stream = await exec.start({ hijack: true, stdin: false })

const stdout = new PassThrough()
const stderr = new PassThrough()
docker.modem.demuxStream(stream, stdout, stderr)

// stream.on('end') is reliable with Tty: false on Linux/macOS Docker 29
await new Promise<void>(resolve => stream.on('end', resolve))
```

### destroy pattern
```typescript
async destroy(containerId: string): Promise<void> {
  const container = docker.getContainer(containerId)
  try {
    await container.stop({ t: 5 })   // 5s grace period
  } catch { /* already stopped */ }
  await container.remove({ force: true })
  this.emit('status', containerId, 'stopped' satisfies SandboxStatus)
}
```

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Docker daemon | All SandboxManager + CodeExecutor | ✓ | 29.3.1 | — |
| `itecify/node-sandbox` image | create('node') | ✓ | latest | run `npm run build:sandbox-images` |
| `itecify/python-sandbox` image | create('python') | ✓ | latest | run `npm run build:sandbox-images` |
| `dockerode` npm package | SandboxManager, CodeExecutor | ✗ (not yet installed) | 4.0.10 | — must install |
| `@types/dockerode` npm package | TypeScript types | ✗ (not yet installed) | 4.0.1 | — must install |
| `tar-stream` (v2) | CodeExecutor.writeFiles() | ✗ (override in root, not yet installed in apps/server) | 2.2.x (pinned) | — must install |

**Missing dependencies with no fallback:**
- `dockerode` — must be added to `apps/server/package.json` and installed
- `@types/dockerode` — must be added as devDependency
- `tar-stream` — must be added to `apps/server/package.json` (the root override pins it to v2 automatically)

**Note on tar-stream:** The root `package.json` has `"overrides": { "tar-stream": "^2.2.0" }`. This applies to all workspace packages. When `apps/server` declares `tar-stream` as a dependency, npm will resolve it to v2 regardless of transitive v3 pulls.

---

## Sources

### Primary (HIGH confidence)
- Live Docker 29.3.1 testing — all patterns verified with running containers
- `@types/dockerode` v4.0.1 type definitions — `HostConfig`, `ExecCreateOptions`, `ExecStartOptions`
- `docker-modem` source — `demuxStream(stream, stdout, stderr): void`
- tar-stream v2.2.0 README — `pack.entry(header, content)` with `uid`/`gid` fields
- `packages/shared/src/constants.ts` — confirmed `MEMORY_LIMIT: '256m'`, `CPU_LIMIT: 0.5`
- Both sandbox images inspected live — `/app` is WORKDIR owned by uid 1000

### Secondary (MEDIUM confidence)
- dockerode GitHub issues #534, #462, #422 — `end` event behavior and `Tty: false` requirement
- moby/moby issue #21651 (PR #28923) — tar header uid/gid respected since Docker 18+
- moby/moby issue #9098 — `docker exec` kill limitation; bash `kill` builtin workaround confirmed

### Tertiary (LOW confidence)
- None — all critical claims verified against live system or official type definitions

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — dockerode 4.0.10 verified, types verified, images present
- Architecture: HIGH — all 3 patterns (create, writeFiles, executeWithTimeout) run live
- Pitfalls: HIGH — most gotchas discovered and confirmed via live testing

**Research date:** 2026-03-29
**Valid until:** 2026-04-28 (stable API surface)
