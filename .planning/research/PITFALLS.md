# Domain Pitfalls

**Domain:** Real-time collaborative AI-powered coding sandbox (Y.js + Hocuspocus + Monaco + Docker + Anthropic Claude)
**Researched:** 2026-03-28
**Confidence:** HIGH (issues verified against official repos and GitHub issue trackers)

---

## Critical Pitfalls

### Pitfall 1: Y.js Awareness States Never Cleaned Up — 30-Second Ghost Cursors + Memory Accumulation

**What goes wrong:**
When a browser tab closes or a network connection drops without a clean WebSocket teardown, the Y.js awareness state for that client remains active on all other peers for up to 30 seconds. In iTECify, this means ghost cursors float in the editor. On the server side (Hocuspocus), if `awareness.destroy()` is never called, the Awareness instance keeps the Y.Doc reference alive in memory indefinitely — confirmed in y-websocket issue #47.

**Why it happens:**
Awareness has no state vector and no efficient sync protocol. It relies purely on a 30-second timeout before marking remote clients as offline. The `WSSharedDoc` in y-websocket originally never destroyed its Awareness instance when all clients disconnected, meaning the interval timer retained a reference and the document map never released the entry.

**How to avoid:**
- On the client (y-websocket provider): listen to the `beforeunload` window event and call `provider.awareness.setLocalState(null)` to signal offline immediately before disconnect.
- On the server (Hocuspocus): ensure you are on Hocuspocus v3+ and y-protocols >= 1.0.2, where the Awareness destroy-on-document-destroy fix is in place.
- When writing awareness update handlers in React components, always return a cleanup function from `useEffect` that removes the listener: `return () => awareness.off("update", handler)`.
- Never store the full `awareness.getStates()` map in React state — subscribe to it and derive display data in the render path instead.

**Warning signs:**
- Cursor decorations that linger after a user closes their tab
- Node.js `--inspect` heap snapshot shows growing `Map` entries with `WSSharedDoc` keys
- Hocuspocus server memory grows steadily under load-test even when clients disconnect cleanly

**Phase to address:** Collab/Editor phase (Dev 1). Implement cleanup in the same PR that introduces awareness cursor rendering.

---

### Pitfall 2: Monaco Editor Breaks SSR — Crashes Next.js App Router Build

**What goes wrong:**
Monaco Editor (and `@monaco-editor/react`) accesses `window`, `navigator`, and spawns Web Workers during module initialization. In Next.js App Router, Server Components are rendered server-side where these globals do not exist. Importing Monaco in any Server Component — or forgetting `'use client'` — produces `ReferenceError: window is not defined` at build time or runtime, halting the entire Next.js server.

Additionally, with Turbopack (the new default bundler in Next.js 15), Monaco's truly dynamic imports like `` import(`${url}`) `` could not be statically analyzed and threw "Module not found" errors. This was tracked in vercel/next.js #72613. The issue was resolved in Next.js 15 (PR #79153 merged), but the fix required `/* turbopackIgnore: true */` directives inside Monaco itself.

**Why it happens:**
Next.js App Router renders all components on the server unless explicitly marked `'use client'`. Monaco assumes a browser environment at import time. Even with `'use client'`, Next.js prerendering still runs the component once on the server before hydrating.

**How to avoid:**
- Use `next/dynamic` with `{ ssr: false }` for all Monaco-related components:
  ```typescript
  const MonacoEditor = dynamic(() => import('@monaco-editor/react'), { ssr: false });
  ```
- Place the dynamic import in a dedicated `'use client'` component file. Do NOT import Monaco anywhere from a Server Component.
- Use `@monaco-editor/react` (the wrapper library) rather than raw `monaco-editor` — it handles loader complexity and is the recommended approach for Next.js.
- Do NOT enable Turbopack in Next.js 15 for this project unless on a version that includes the Monaco fix (post PR #79153). Use webpack (default when not passing `--turbopack` flag).
- In `next.config.ts`, if using webpack manually, add `monaco-editor-webpack-plugin` to configure worker files.

**Warning signs:**
- `ReferenceError: window is not defined` in server logs at startup
- `ReferenceError: navigator is not defined` during `next build`
- "Module not found" errors for Monaco worker paths when Turbopack is active

**Phase to address:** Collab/Editor phase (Dev 1). The `'use client'` boundary and `dynamic()` import must be established in the very first commit that introduces the editor component.

---

### Pitfall 3: Hocuspocus Authentication Fails Silently on Reconnect — Users Get Locked Out

**What goes wrong:**
Hocuspocus (pre-v3) has a bug where after an idle timeout the server closes the WebSocket with code 4401 (Unauthorized). On reconnect, the `HocuspocusProvider` keeps `isAuthenticated: true` from the prior session and does not re-send the auth token. The server rejects the unauthenticated connection, the provider logs "An authentication token is required, but you didn't send one… Won't try again," and the user is silently locked out of the collaborative document. The misleading close code also caused a cascade: a warning appearing in the console even when a valid token was sent, because the server uses 4401 for non-auth events like idle timeouts (issue #566, issue #813).

**Why it happens:**
The `HocuspocusProvider` authentication state machine does not reset `isAuthenticated` when a new WebSocket connection is established after a server-side timeout. The provider conflates idle timeout disconnection with normal client-initiated disconnection. Fixed in Hocuspocus v3.

**How to avoid:**
- Pin `@hocuspocus/server` and `@hocuspocus/provider` to v3+. Confirm version in `package.json` before starting development.
- In the `onAuthenticate` hook on the server, validate the NextAuth JWT using NextAuth's own `decode()` function — do NOT use `jwt.verify()` directly because NextAuth encrypts its JWTs with AES-256-GCM, which is incompatible with standard `jsonwebtoken` verify.
- Provide the token dynamically (as a function) rather than as a static string in the `HocuspocusProvider` constructor so that a fresh token is fetched on every reconnect:
  ```typescript
  new HocuspocusProvider({
    url: 'ws://localhost:3001',
    name: documentName,
    token: async () => session.accessToken, // re-evaluated on each connect
  });
  ```
- Set up an explicit `onClose` handler to detect code 4401 and force re-authentication rather than relying on the automatic reconnect path.

**Warning signs:**
- Users see "collaboration disconnected" state that never recovers after leaving a tab idle for 15+ minutes
- Console shows "An authentication token is required, but you didn't send one" even when a token is configured
- Awareness state shows user as present but document edits are rejected

**Phase to address:** Collab/Editor phase (Dev 1) — authentication must be wired correctly in the initial Hocuspocus integration, not retrofitted later.

---

### Pitfall 4: Hocuspocus SQLite Document Not Unloaded After Redis Lock Failure

**What goes wrong:**
When the Hocuspocus SQLite (or any persistence) extension's `storeDocument` hook throws (e.g., due to lock contention, write failure, or a serialization error), the document is NOT unloaded from the in-memory `documents` Map. Over time, documents accumulate in server RAM even after all clients have disconnected. Confirmed in Hocuspocus issue #846, closed as fixed April 2025. For the iTECify project (which uses SQLite without Redis), the trigger is write serialization errors under concurrent saves.

**Why it happens:**
SQLite operates with a single write lock: only one write transaction can run at a time; concurrent writes return `SQLITE_BUSY`. If Hocuspocus fires multiple `storeDocument` hooks simultaneously (e.g., two users simultaneously stop editing the same document), one write will fail, the hook throws, and the document cleanup path is bypassed.

**How to avoid:**
- Use `@hocuspocus/extension-sqlite` v3+ (post fix in PR #895). Verify the installed version after `npm install`.
- Configure SQLite with `WAL` (Write-Ahead Logging) mode to improve concurrent read performance:
  ```typescript
  new SQLite({ database: 'collab.db' })
  // In onListen hook, run: db.pragma('journal_mode = WAL')
  ```
- Add a server-side cleanup interval that scans for documents with zero connections and manually calls `server.documents.delete(name)` as a safety net, matching the workaround described in issue #846.
- Never use in-memory SQLite (`:memory:`) in production — it wipes all Y.Doc state on server restart and the error is silent.

**Warning signs:**
- Hocuspocus process RSS memory grows steadily during a dev session without declining after users leave
- SQLite write errors appearing in Hocuspocus server logs
- Document state is lost after server restart (indicates you accidentally left `:memory:` in the config)

**Phase to address:** Collab/Editor phase (Dev 1) — persistence must be configured with WAL mode in the same PR that introduces Hocuspocus, not added later.

---

### Pitfall 5: Docker Container Lifecycle — Zombie Containers and Resource Exhaustion

**What goes wrong:**
When a user closes their browser or a Socket.io connection drops before the sandbox session is explicitly terminated, the Docker container continues running indefinitely. With 256MB memory limit and 100 PID limit per container, even a few leaked containers under a dev session will exhaust available system resources. Dockerode does not automatically clean up containers on process exit, and if the Node.js server crashes (or is restarted), any reference to running containers is lost entirely — the containers become orphaned with no way to tie them back to a session.

Additionally, Node.js as PID 1 inside containers does not receive SIGTERM unless the Dockerfile uses `EXEC` form (`CMD ["node", "server.js"]`, not `CMD node server.js`). Shell form wraps the command in `/bin/sh -c`, which intercepts signals and does not forward them to the child process.

**Why it happens:**
Dockerode's API is purely imperative: create/start/stop/remove must all be called explicitly. There is no lifecycle management built in. The sandbox execution model (create container → execute code → wait → read output) is straightforward, but edge cases (network drop, user navigating away, AI-triggered runaway code, 30s timeout exceeded) all bypass the happy-path cleanup.

**How to avoid:**
- Implement a container registry: store `{ containerId, userId, projectId, createdAt, lastPing }` in memory (or Redis for multi-process) on every container create. On Socket.io `disconnect`, look up all containers for that socket and call `container.stop()` → `container.remove({ force: true })`.
- Add a background sweeper that runs every 60 seconds and removes any container whose `lastPing` is older than the `IDLE_TIMEOUT` constant (15min per project spec) using `dockerode.listContainers({ all: false })` and comparing against the registry.
- Use `autoRemove: true` in `dockerode.createContainer` options so the Docker daemon removes the container filesystem when the container exits — this prevents disk space accumulation from stopped containers.
- Enforce the 30-second exec timeout from project spec by wrapping `container.exec()` calls with `AbortController` and calling `exec.inspect()` then `container.kill()` if the timeout fires.
- For Dockerfile CMD: always use exec form: `CMD ["node", "index.js"]` — never shell form.

**Warning signs:**
- `docker ps` showing containers with names like `sandbox-*` running after users have disconnected
- `docker stats` showing memory headroom shrinking over a dev session
- Server restart leaves orphaned containers visible in `docker ps -a`

**Phase to address:** Sandbox/Terminal phase (Dev 2) — the container registry and sweeper must be in the first working sandbox PR. Retrofitting lifecycle management after the feature is built requires touching every code path.

---

### Pitfall 6: AI Writing to Y.Doc Corrupts the Document on Repeated ClientID Reuse

**What goes wrong:**
The Yjs CRDT assigns each `Y.Doc` instance a random `clientID` (a 32-bit integer) that is used to uniquely identify every operation in the document history. If the AI peer (packages/ai-peer) creates a new `Y.Doc` per request but somehow reuses an existing `clientID` — or if two server-side Y.Doc instances share the same ID — the document can become permanently corrupted because the CRDT history becomes ambiguous and unresolvable. The Yjs FAQ explicitly warns: "if two Y.Doc instances with the same clientID exist, the document might get permanently corrupted."

Additionally, when the AI writes large chunks via `yText.insert()` in a tight loop (e.g., streaming token-by-token), it generates one Yjs operation per token. Applying 500+ operations in rapid succession without using `ydoc.transact()` causes a separate awareness/observer event flood on all connected clients, creating visible editor lag.

**Why it happens:**
- Server-side Y.Doc instances are ephemeral and created fresh for each AI invocation — but if the AI peer maintains a shared `Y.Doc` across requests for the same document, it must use `HocuspocusProvider` (not a local doc) to avoid divergence.
- Developers unfamiliar with Y.js sometimes call `yText.insert()` in a streaming `for...of` loop without wrapping in a transaction.

**How to avoid:**
- The AI peer must connect to Hocuspocus as a first-class WebSocket client using `HocuspocusProvider` — it must never write to a local `Y.Doc` and manually sync. This ensures the clientID is assigned by Hocuspocus and is unique per session.
- Batch all AI-generated text into a single `ydoc.transact(() => { ... })` block. For streaming Claude responses, accumulate the full delta, then apply in one transaction once the stream completes (or at a throttled interval of ~200ms).
- For partial streaming updates, use a dedicated `Y.Map` key (`ai-suggestions`) as specified in YDOC_KEYS — never write partial results directly to the `files` Y.Map, which would trigger editor re-renders on every token.
- Do NOT persist the AI peer's `clientID` across sessions — let Y.js generate a new random ID per connection.

**Warning signs:**
- Multiple users seeing different document content that never converges (split-brain)
- Console errors: "Mismatched types" or "Unknown type" in Yjs internals
- AI edits cause the editor cursor to jump for all connected users simultaneously (indicates no transaction wrapping)
- Editor becomes unresponsive during AI response generation

**Phase to address:** AI phase (Dev 3), with the integration contract (ai-types.ts in packages/shared) defined early so Dev 3 knows to connect as a Hocuspocus peer, not a REST endpoint.

---

### Pitfall 7: npm Workspaces TypeScript Resolution Breaks at Runtime — "exports" Field Not Respected

**What goes wrong:**
TypeScript resolves `packages/shared` correctly at type-check time via workspace symlinks, but at runtime (Node.js `require()`), the `exports` field in `package.json` governs what can be imported. If `packages/shared/package.json` defines an `exports` map that does not include a subpath entry, importing `@itecify/shared/socket-events` produces `ERR_PACKAGE_PATH_NOT_EXPORTED` at runtime even though TypeScript reported no errors. This is tracked in microsoft/TypeScript #54359.

Additionally, if TypeScript `moduleResolution` is set to `node` (the legacy resolver) rather than `bundler` or `node16`/`nodenext`, TypeScript will not even check the `exports` field, masking the mismatch between what TypeScript resolves and what Node.js resolves. The build passes, but the server crashes on startup.

**Why it happens:**
The TypeScript compiler and the Node.js runtime use different module resolution algorithms by default. Legacy `"moduleResolution": "node"` predates the `exports` field and ignores it entirely. The error is therefore invisible during `tsc --noEmit` but catastrophic at runtime.

**How to avoid:**
- Set `"moduleResolution": "bundler"` in the root `tsconfig.json` for the Next.js app (which Webpack/Turbopack handles) and `"moduleResolution": "node16"` in server-side packages.
- In `packages/shared/package.json`, declare explicit `exports` for every entry point used across the monorepo:
  ```json
  {
    "exports": {
      ".": { "types": "./src/index.ts", "default": "./src/index.ts" },
      "./socket-events": { "types": "./src/socket-events.ts", "default": "./src/socket-events.ts" },
      "./yjs-schema": { "types": "./src/yjs-schema.ts", "default": "./src/yjs-schema.ts" },
      "./ai-types": { "types": "./src/ai-types.ts", "default": "./src/ai-types.ts" },
      "./constants": { "types": "./src/constants.ts", "default": "./src/constants.ts" }
    }
  }
  ```
- Enable TypeScript project references (`"composite": true` in each package tsconfig, `"references"` in root tsconfig) and use `tsc --build` in CI to ensure build order respects inter-package dependencies.
- Never use `compilerOptions.paths` as a substitute for proper `exports` configuration — paths are TypeScript-only and do not affect runtime resolution.

**Warning signs:**
- `ERR_PACKAGE_PATH_NOT_EXPORTED` in server logs on startup, not during `tsc`
- `tsc --noEmit` passes but `node dist/server.js` crashes
- One developer's editor shows no type errors but another's shows "Cannot find module" (indicates inconsistent `moduleResolution` settings)

**Phase to address:** Scaffold phase (all developers, Day 1). The `packages/shared/package.json` exports map and root tsconfig `moduleResolution` settings must be defined before any cross-package imports are written. Fixing this retroactively requires touching every import statement.

---

### Pitfall 8: NextAuth.js v5 — Environment Variables, Cookie Names, and Edge Runtime Break Existing v4 Patterns

**What goes wrong:**
Developers migrating v4 knowledge to v5 encounter three silent failures:

1. **NEXTAUTH_SECRET still set, AUTH_SECRET not set**: v5 only reads `AUTH_SECRET`. Sessions are created but cannot be decrypted, causing immediate signed-out state on every request with no error message.
2. **Session cookie name changed**: v4 used `next-auth.session-token`; v5 uses `authjs.session-token`. Any middleware or custom cookie logic reading the old name silently gets no session.
3. **Prisma adapter in middleware**: The `@auth/prisma-adapter` cannot run in Next.js Edge Runtime (middleware.ts). Importing it directly in middleware causes `TypeError: Cannot read properties of undefined` or "PrismaClient is unable to run in Edge Runtime" — because Prisma generates Node.js-specific bindings.

**Why it happens:**
v5 (Auth.js) is a ground-up rewrite with different env var names, a new unified `auth()` API, and strict edge/node runtime separation. Developers copy-paste v4 patterns from Stack Overflow or old tutorials without checking the v5 migration guide.

**How to avoid:**
- Set `AUTH_SECRET` (not `NEXTAUTH_SECRET`) in `.env.example` from day one. Add a startup check that throws if `AUTH_SECRET` is absent.
- Use the split-configuration pattern for edge compatibility:
  - `apps/web/auth.config.ts`: exports plain config object (no adapter, no database access)
  - `apps/web/auth.ts`: imports config + Prisma adapter, calls `NextAuth()`, exports `{ handlers, auth, signIn, signOut }`
  - `apps/web/middleware.ts`: imports from `auth.config.ts` only, creates its own `NextAuth(config)` for edge use
- Replace all v4 session access patterns:
  - `getServerSession()` → `auth()` in Server Components
  - `getSession()` → `auth()` in Route Handlers
  - `useSession()` can remain in Client Components (unchanged)
- Use `@auth/prisma-adapter` (not `@next-auth/prisma-adapter` — different package scope).
- Set `AUTH_URL` explicitly in production even though it is optional in dev.

**Warning signs:**
- `useSession()` returns `status: "unauthenticated"` immediately after sign-in
- GitHub OAuth callback redirects correctly but session is null on the next request
- `[auth][error] JWTDecryptionFailed` in server logs (wrong or missing `AUTH_SECRET`)
- Middleware.ts build fails with "PrismaClient is not a constructor" in edge runtime

**Phase to address:** Scaffold phase (Dev 1). Auth must be wired before any protected route is created — fixing the split configuration pattern after routes exist requires touching every server component and route handler.

---

### Pitfall 9: Socket.io and Hocuspocus — Two Ports, Double CORS, Token Not Shared

**What goes wrong:**
The iTECify architecture correctly splits Hocuspocus (port 3001) and Socket.io (port 3002). However, the frontend must authenticate against both servers using the same NextAuth session. If CORS is not explicitly configured on port 3002 to accept `http://localhost:3000`, the initial Socket.io HTTP polling handshake (which precedes the WebSocket upgrade) is blocked by the browser — WebSocket connections themselves are not subject to CORS, but Socket.io's long-polling fallback and the initial handshake ARE.

Additionally, Hocuspocus requires the auth token passed as the `token` parameter in `HocuspocusProvider`, while Socket.io uses the `auth` option in the client constructor. If the token retrieval is async and the component mounts before the session loads, both connections will initialize with `undefined` tokens, triggering authentication failures that may not retry properly.

**Why it happens:**
Socket.io requires explicit CORS configuration from v3 onwards. The browser treats `localhost:3000` and `localhost:3002` as different origins. Many tutorials use the same-origin setup and omit CORS configuration entirely.

**How to avoid:**
- On the Express + Socket.io server (port 3002), configure CORS explicitly:
  ```typescript
  const io = new Server(httpServer, {
    cors: {
      origin: process.env.FRONTEND_URL ?? 'http://localhost:3000',
      credentials: true,
    },
  });
  ```
- On the client, use the Socket.io `auth` option for token passing:
  ```typescript
  const socket = io('http://localhost:3002', {
    auth: { token: session.accessToken },
  });
  ```
- Do NOT initialize either `HocuspocusProvider` or `io()` until the NextAuth session is confirmed loaded. Use a `useEffect` with `session` as a dependency, and guard with `if (!session) return`.
- Implement a `verifyToken` middleware on the Socket.io server that calls NextAuth's `decode()` to validate the JWT before allowing connection.
- For Hocuspocus, pass `token` as a function (see Pitfall 3) so reconnects always get a fresh token from the session.

**Warning signs:**
- Browser console: "Cross-Origin Request Blocked" when app loads on port 3000
- Socket.io connection attempts fail with HTTP 400/403 before WebSocket upgrade
- Hocuspocus connects but collaboration edits are silently discarded (indicates auth hook threw but was swallowed)
- Both connections drop simultaneously when the NextAuth token expires

**Phase to address:** Integration phase. Each server must have CORS configured before the frontend connects. Verify with a standalone test client before wiring up the full React app.

---

### Pitfall 10: Anthropic Claude API Streaming Hangs Indefinitely — No Idle Timeout

**What goes wrong:**
The Anthropic TypeScript SDK's streaming API has no built-in idle timeout. If the API connection stalls mid-stream (network hiccup, server-side issue), the SDK will wait indefinitely with no error and no timeout. The Socket.io socket connected to the user's terminal hangs, the event loop in the ai-peer worker is occupied, and the user sees a loading spinner forever. This is tracked in anthropic-sdk-typescript issue #867 (open as of research date).

**Why it happens:**
The Anthropic SDK's streaming response object does not monitor for the absence of SSE ping events. The `for await...of stream` loop blocks indefinitely when no new events arrive.

**How to avoid:**
- Wrap every Claude API streaming call with a watchdog using `AbortController`:
  ```typescript
  const controller = new AbortController();
  let lastEventAt = Date.now();
  const watchdog = setInterval(() => {
    if (Date.now() - lastEventAt > 90_000) { // 90 second idle threshold
      controller.abort();
    }
  }, 10_000);

  const stream = await anthropic.messages.stream({ ... }, { signal: controller.signal });
  for await (const chunk of stream) {
    lastEventAt = Date.now();
    // emit chunk via Socket.io
  }
  clearInterval(watchdog);
  ```
- When the Socket.io connection for a user disconnects, immediately call `controller.abort()` on any in-flight Claude stream associated with that user.
- Add a maximum response timeout (e.g., 120 seconds total) as a hard upper bound, independent of idle detection.
- Emit a `ai:error` Socket.io event (matching the socket-events.ts contract) so the frontend can show an error state rather than spinning indefinitely.

**Warning signs:**
- ai-peer process CPU at 0% but `for await` loop never exits
- Node.js event loop shows blocked promise in `--inspect` profiler
- Users report "AI stopped responding" with no error in the UI
- Memory of ai-peer process grows slowly (accumulating unresolved promises)

**Phase to address:** AI phase (Dev 3). Timeout and abort handling must be in the initial Claude integration PR — it is invisible during happy-path testing but guaranteed to appear in production.

---

## Sandbox Execution Pitfalls (Milestone v1.1 — Docker + Dockerode + xterm.js + Socket.io)

The following pitfalls are specific to adding Docker sandbox execution to the existing Express server. They are documented at the level of detail required for Dev 2 to implement the sandbox pipeline without hitting them.

---

### Sandbox Pitfall 1: dockerode TTY/Non-TTY Stream Mismatch — Output Is Garbage or Never Ends

**What goes wrong:**
When creating a Docker exec (`container.exec()`) without a TTY (`Tty: false`), Docker wraps the output in a multiplexed frame protocol: each chunk has an 8-byte header — byte 0 is the stream type (1=stdout, 2=stderr), bytes 4–7 are the payload length as a big-endian uint32. If the code reads the raw stream without demultiplexing, the output contains binary frame headers interleaved with text, producing garbage in the terminal.

Conversely, when `Tty: true`, Docker does NOT multiplex — stdout and stderr are merged into a single raw byte stream with no headers. If `modem.demuxStream()` is called on a TTY stream, it misreads the framing, often producing no output or hanging.

The third failure mode: `demuxStream()` does not forward the `end` event to the piped output streams. Attaching a listener to `demuxedStdout.on('end', ...)` never fires. The `end` event must be listened on the original muxed stream, before demuxing.

**Why it happens:**
The Docker Remote API has two distinct stream formats based on the TTY flag, and the choice is made at exec-create time, not at read time. Developers expect a single unified interface but must handle two fundamentally different wire formats. Confirmed in dockerode issues #422, #534, #466.

**How to avoid:**
- For the interactive bash terminal (persistent session, bidirectional stdin): use `Tty: true` with `container.attach({ stream: true, stdin: true, stdout: true, stderr: true, hijack: true })`. Pipe `socket data` → `stream` (stdin) and `stream` → `socket.emit('terminal:output')` (stdout/stderr merged).
- For one-shot code execution (run button): use `Tty: false` with `container.exec()`. Call `modem.demuxStream(execStream, stdoutPassThrough, stderrPassThrough)` to separate streams. Listen for `end` on the `execStream` itself, not on `stdoutPassThrough`:
  ```typescript
  exec.start({ hijack: true, stdin: false }, (err, execStream) => {
    container.modem.demuxStream(execStream, stdoutStream, stderrStream);
    execStream.on('end', () => { /* execution complete */ });
    execStream.resume(); // critical — must consume the stream or it stalls
  });
  ```
- Never mix TTY modes: terminal sessions use `Tty: true` (attach); code execution uses `Tty: false` (exec + demux).
- For the interactive terminal specifically: after writing to the attach stream, call `stream.write(data)` — do NOT call `stream.end()` between commands or the container's bash process terminates.

**Warning signs:**
- Terminal output contains sequences like `\x01\x00\x00\x00\x00\x00\x00\x0d` at the start of every line (raw multiplex frame headers)
- `on('end')` callback on a demuxed stream never fires even after the command completes
- Terminal appears to hang after one command (stream stalled because `execStream.resume()` was not called)
- stderr output appears interleaved with garbled binary data in stdout

**Phase to address:** Sandbox/Terminal (Dev 2) — wire TTY mode correctly in the initial exec implementation. The two modes (terminal attach vs. one-shot exec) should be separate code paths.

---

### Sandbox Pitfall 2: dockerode putArchive — Tar Format Rejected by Docker Daemon

**What goes wrong:**
`container.putArchive(tarStream, { path: '/workspace' })` rejects with "Error processing tar file(exit status 1): unexpected EOF" or "archive/tar: invalid tar header" in two documented scenarios:

1. **Passing raw file content instead of a tar stream**: the most common mistake. You must wrap file content in a proper tar archive using `tar-stream` before passing to `putArchive`. Docker's daemon parses the USTAR tar format strictly — raw bytes are not accepted.
2. **Incorrect tar entry header attributes**: tar-stream encodes file metadata (particularly GID = 0) in a way that Docker's Go `archive/tar` parser rejects as malformed. This is reproducible by chgrp'ing files to group 0 before archiving with tar-fs (which uses tar-stream internally). The `tar` CLI and `fstream` succeed where tar-stream fails.

The size field in the tar header is critical: it must be set to the exact byte length of the file content before calling `pack.entry()`. If omitted or wrong, Docker receives a truncated or oversized payload and returns unexpected EOF.

**Why it happens:**
The Docker daemon's tar parser (Go `archive/tar`) is stricter than most client-side tar implementations about header field values. The `tar-stream` library implements USTAR with pax extended headers but serializes some edge-case metadata values in a format the Go parser rejects. Confirmed in dockerode issues #240 and #535, and the cgmartin/node-tar-dockerode-repro repository.

**How to avoid:**
Use `tar-stream` directly with explicit, minimal headers. Do not rely on auto-detection of file attributes from the filesystem:
```typescript
import tar from 'tar-stream';

function createTarStream(files: { name: string; content: string }[]): NodeJS.ReadableStream {
  const pack = tar.pack();
  for (const file of files) {
    const buffer = Buffer.from(file.content, 'utf8');
    pack.entry(
      {
        name: file.name,
        size: buffer.length,   // REQUIRED — must match buffer.length exactly
        mode: 0o644,
        uid: 1000,
        gid: 1000,
        type: 'file',
      },
      buffer
    );
  }
  pack.finalize();
  return pack;
}
```

Key rules:
- Always set `size` explicitly to `buffer.length`. Never omit it.
- Set `uid` and `gid` to the non-root user inside the sandbox image (1000:1000). Do NOT use 0 as GID.
- Use `pack.entry(header, buffer, callback)` form (synchronous buffer) rather than the streaming entry form for small files — eliminates size calculation bugs.
- The `path` option in `putArchive` is the destination directory inside the container, not a file path.

**Warning signs:**
- `putArchive` callback returns `StatusCode: 400` or `StatusCode: 500`
- Server logs contain: "Error processing tar file (exit status 1): unexpected EOF"
- Server logs contain: "archive/tar: invalid tar header"
- Files appear to copy successfully (no error) but are absent or truncated inside the container

**Phase to address:** Sandbox/Terminal (Dev 2) — the `writeFiles` step of the code executor. Write a unit test that calls `putArchive` and then `exec ls /workspace` to verify files landed correctly.

---

### Sandbox Pitfall 3: Container Pool Race Condition — Double-Acquire and Exhaustion Under Concurrent Requests

**What goes wrong:**
The container pool pre-warms N containers per language. When multiple simultaneous requests arrive (e.g., three users all click "Run" within 100ms of each other), a naive pool implementation acquires the same container for multiple requests — because Node.js's event loop is single-threaded but multiple `async` calls may interleave between the `check if available` and `mark as acquired` operations.

A secondary failure: when the pool is exhausted (all containers busy), subsequent requests either block forever or throw. If there is no timeout on pool acquisition, a stalled container (code in an infinite loop) prevents all new executions for that language until the 30-second exec timeout fires.

A third failure: if container start fails during pre-warm (e.g., Docker daemon not yet ready at server startup), the pool entry is left in an inconsistent state — neither in the available set nor removed from the pool size count. Subsequent acquire calls see a full pool with no available containers and deadlock.

**Why it happens:**
JavaScript's event loop is single-threaded, but `async/await` creates interleave points at every `await`. A check-then-act pattern (`if (pool.available.length > 0) { const c = pool.available.shift() }`) is NOT atomic across two async calls that both pass the check before either shifts.

**How to avoid:**
- Protect pool acquire with a synchronous guard. Since Node.js is single-threaded, a synchronous `shift()` is atomic:
  ```typescript
  class ContainerPool {
    private available: Container[] = [];
    private inUse: Set<string> = new Set();

    acquire(): Container | null {
      // synchronous — safe in single-threaded Node.js
      const container = this.available.shift() ?? null;
      if (container) this.inUse.add(container.id);
      return container;
    }
  }
  ```
- Never `await` between checking availability and taking from the pool — any `await` is an interleave point.
- Add an acquisition queue: if no container is available, add the request to a `Promise`-based queue. When a container is released, dequeue the next waiter:
  ```typescript
  private waiters: Array<(c: Container) => void> = [];
  ```
- Set a max wait timeout (e.g., 10 seconds) on the acquisition queue. If no container is available within the timeout, reject with a `SandboxBusy` error and emit `sandbox:status` event to the client.
- On server startup, catch container start failures during pre-warm individually. A failed container must not count toward pool capacity — retry with exponential backoff or skip and log.

**Warning signs:**
- Two concurrent run requests produce output that appears mixed or belongs to the wrong session (double-acquire)
- `docker ps` shows more containers `inUse` than the pool size allows
- All subsequent executions hang after one execution triggers an infinite loop (pool exhausted by unreleased container)
- Server startup log shows pre-warm errors but pool reports full capacity

**Phase to address:** Sandbox/Terminal (Dev 2) — the `SandboxPool` class. Write a stress test that fires 10 concurrent acquire calls and verifies each receives a unique container.

---

### Sandbox Pitfall 4: xterm.js Breaks Next.js SSR — "window is not defined" Even With "use client"

**What goes wrong:**
xterm.js accesses `document`, `window`, and `HTMLElement` at module import time, not just at instantiation. In Next.js App Router, marking a component `'use client'` is not sufficient — Next.js still runs the module on the server during prerendering. Adding `'use client'` stops React from treating the component as a Server Component, but the module-level code still executes on the server, causing `ReferenceError: window is not defined`.

The same failure applies to xterm addons (`xterm-addon-fit`, `xterm-addon-web-links`): they must also be dynamically imported, not statically at the top of the file. A static import of any xterm module in a `'use client'` file will crash.

The `xterm-addon-fit` addon calls `element.getBoundingClientRect()` synchronously in `fit()`. Calling `fitAddon.fit()` before the terminal's DOM container has been painted (e.g., inside a `useEffect` without waiting for the ref to have dimensions) returns `cols: 0, rows: 0` and the terminal renders as invisible.

**Why it happens:**
Next.js App Router executes `'use client'` modules on the server for the initial HTML generation (for hydration purposes). xterm.js has browser API dependencies that cannot be polyfilled or conditionally executed. The only escape is `next/dynamic` with `ssr: false`, which completely excludes the module from the server bundle.

**How to avoid:**
- Use `next/dynamic` with `{ ssr: false }` for the entire Terminal component. Do not use a static import of xterm anywhere in the component tree:
  ```typescript
  // In the page or parent component:
  const Terminal = dynamic(() => import('@/components/Terminal'), { ssr: false });
  ```
- Inside the dynamically-loaded Terminal component, use `useEffect` to instantiate xterm and addons — never at component scope or module scope:
  ```typescript
  useEffect(() => {
    const { Terminal } = await import('xterm');
    const { FitAddon } = await import('xterm-addon-fit');
    const term = new Terminal({ ... });
    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(containerRef.current!);
    fitAddon.fit(); // safe here — DOM is painted
  }, []);
  ```
- For `fit()` to produce correct dimensions, the container `div` must have explicit CSS height. A container with `height: auto` or `height: 0` returns zero from `getBoundingClientRect()`. Use `height: 100%` with a parent that has a fixed or flexbox-computed height.
- Call `fitAddon.fit()` in a `ResizeObserver` callback (not `window.resize`) to handle container resizes that do not change window dimensions.

**Warning signs:**
- `ReferenceError: window is not defined` in Next.js server startup logs despite `'use client'` directive
- Terminal container renders but shows no cursor and accepts no input (`fit()` returned 0x0)
- `next build` succeeds but the page crashes on first render in production
- xterm addon import throws "Cannot read properties of undefined (reading 'style')"

**Phase to address:** Sandbox/Terminal (Dev 2) — the Terminal React component. The `dynamic()` wrapper must be the first line written, before any terminal logic is added.

---

### Sandbox Pitfall 5: Socket.io Terminal Session — Ghost Connections and Memory Leaks on Disconnect

**What goes wrong:**
In the iTECify architecture, `terminal:input` events carry stdin data from the browser to the container's bash process. If the Socket.io `disconnect` event handler does not clean up the associated container attach stream, the stream remains open and accumulates in memory. With the Node.js HTTP server's underlying TCP connection closed, writing to the stream produces unhandled `EPIPE` errors that can crash the process if not caught.

A secondary failure: if a user reconnects (e.g., browser reload), a new Socket.io connection creates a new container or acquires a new pool container — but the old container from the previous connection is never released back to the pool. Over a 30-minute dev session with several page reloads, the pool is exhausted by containers that are technically running but have no associated client.

Socket.io's room system also accumulates empty rooms. If the terminal handler joins the socket to a room (`socket.join(projectId)`) but does not leave on disconnect, Socket.io retains the room in its adapter map indefinitely. This is a confirmed bug in Socket.io v4 where `socket.join()` called after disconnection causes the room to never be removed.

**Why it happens:**
Socket.io fires `disconnect` but does not automatically clean up application-level state. Container attach streams, pool leases, and room memberships are all application responsibility. The event-driven architecture makes it easy to add resources in `connect` handlers without a corresponding `disconnect` cleanup.

**How to avoid:**
- In every Socket.io connection handler, maintain a cleanup registry keyed by `socket.id`. On `disconnect`, run all registered cleaners:
  ```typescript
  const cleanupRegistry = new Map<string, (() => void)[]>();

  io.on('connection', (socket) => {
    const cleanup: (() => void)[] = [];
    cleanupRegistry.set(socket.id, cleanup);

    // ... register resources:
    cleanup.push(() => attachStream.destroy());
    cleanup.push(() => pool.release(container));

    socket.on('disconnect', () => {
      cleanupRegistry.get(socket.id)?.forEach(fn => fn());
      cleanupRegistry.delete(socket.id);
    });
  });
  ```
- Always destroy attach streams before releasing a container back to the pool. A stream with active listeners keeps the container marked as busy in Node.js's internal state even after the socket disconnects.
- Catch `EPIPE` errors on container streams: `attachStream.on('error', (err) => { if (err.code !== 'EPIPE') throw err; })`.
- Use `io.engine.on('connection', (rawSocket) => { rawSocket.request = null; })` per the Socket.io memory usage docs to discard the HTTP request reference that Socket.io holds by default.
- Map `socket.id` → `container.id` so that on reconnect, the server can detect the same user arriving and optionally resume the same container rather than creating a new one.

**Warning signs:**
- `docker ps` shows more running containers than active browser sessions
- Node.js process heap grows by ~2MB per page reload during a dev session
- Unhandled `EPIPE` errors in server logs after browser tab refresh
- `io.sockets.adapter.rooms` Map grows unboundedly over a dev session (visible via `io.sockets.adapter.rooms.size`)

**Phase to address:** Sandbox/Terminal (Dev 2) — the Socket.io connection handler in `apps/server/src/express.ts`. The cleanup registry must be wired before the terminal feature is tested.

---

### Sandbox Pitfall 6: Exec Timeout — AbortController Does Not Kill the Docker Process

**What goes wrong:**
The project spec requires a 30-second exec timeout (`SANDBOX.EXEC_TIMEOUT_MS = 30_000`). A common implementation wraps the exec with `setTimeout` and calls `container.kill()` on expiry. This has two failure modes:

1. **`container.kill()` kills the entire container**, ending the bash session for the interactive terminal. For one-shot execution this may be acceptable, but it means every timeout destroys the container and forces a new pool acquire — negating pre-warming.
2. **`exec.inspect()` is required to get the PID** of the running exec to kill only the exec process without killing the container. But `exec.inspect()` is an async call, and by the time it resolves, the process may have already finished or the PID may be stale.

Additionally, `AbortController` cannot directly cancel a dockerode exec stream — it cancels the underlying HTTP request (the dockerode API call), but the Docker daemon continues running the process inside the container. The container process must be killed via a separate `container.exec({ Cmd: ['kill', '-9', pid] })` call.

**Why it happens:**
Docker's exec API creates a process inside the container and streams its output to the API caller. Cancelling the HTTP stream via `AbortController` disconnects the output pipe but does not send a signal to the container process. The process runs to completion inside the container regardless.

**How to avoid:**
- For one-shot execution (run button): use a separate exec command to run the code with a `timeout` prefix inside the container:
  ```typescript
  Cmd: ['timeout', '30s', 'node', '/workspace/main.js']
  ```
  The `timeout` binary (standard in the sandbox image) sends `SIGTERM` then `SIGKILL` to the child process after the specified duration. This is more reliable than external timeouts and does not kill the container.
- For the interactive terminal (persistent bash): do NOT use per-exec timeouts. The container-level idle timeout (15 minutes) handles abandoned sessions. The exec timeout only applies to programmatic one-shot executions.
- On timeout, emit `sandbox:status` with `status: 'error'` and an error message to the client before attempting cleanup, so the UI updates immediately.
- Do NOT use `container.kill()` (kills entire container) for exec timeout — use `timeout` inside the container or `exec` a `kill` signal to the specific process PID.

**Warning signs:**
- "Run" button timeout destroys the terminal session requiring a full page reload
- Container processes survive beyond the timeout (visible in `docker exec container_id ps aux`)
- Server logs show `container.kill()` being called but the container start times for the terminal session reset (container replaced)

**Phase to address:** Sandbox/Terminal (Dev 2) — the `executeWithTimeout` function. Write a test case that runs `sleep 60` and verifies the exec terminates in ~30 seconds without killing the container.

---

### Sandbox Pitfall 7: xterm.js Resize Not Propagated to PTY — Garbled Output After Window Resize

**What goes wrong:**
When the browser window or terminal container is resized, `fitAddon.fit()` recalculates the terminal dimensions and emits a `resize` event with the new `cols` and `rows`. If this resize is not propagated to the Docker container's pseudo-terminal (PTY) via a resize exec, the PTY inside the container retains its original dimensions. Long lines wrap at the original column count, commands that detect terminal width (like `ls --color`, `python` REPL, editors like `nano`) produce garbled output, and readline-based programs render incorrectly.

**Why it happens:**
Docker's PTY is a kernel-level pseudo-terminal with a fixed size set at creation time. xterm.js only manages the browser-side rendering — it has no automatic connection to the container PTY. The developer must explicitly call `container.resize({ h: rows, w: cols })` whenever dimensions change, using the dockerode `container.resize()` API (which calls Docker's `POST /containers/{id}/resize` endpoint).

**How to avoid:**
- Subscribe to xterm's `resize` event and forward the new dimensions to the server via Socket.io:
  ```typescript
  term.onResize(({ cols, rows }) => {
    socket.emit('terminal:resize', { cols, rows });
  });
  ```
- On the server, handle `terminal:resize` by calling dockerode's resize API:
  ```typescript
  socket.on('terminal:resize', async ({ cols, rows }) => {
    const container = registry.get(socket.id)?.container;
    if (container) {
      await container.resize({ h: rows, w: cols });
    }
  });
  ```
- Call `fitAddon.fit()` in a `ResizeObserver` on the terminal container element, not just on `window.resize` — the terminal panel may resize independently of the window.
- On initial terminal open, call `container.resize()` once after `fitAddon.fit()` to synchronize the PTY to the initial rendered size. The default Docker PTY size is 80x24, which may not match the browser terminal size.
- Note: `container.resize()` only works when the container was started with `Tty: true`. For non-TTY execs, resize is not applicable.

**Warning signs:**
- Long command output wraps at column 80 regardless of terminal panel width
- Python REPL or node REPL renders with garbled line continuation
- `stty size` inside the container returns `24 80` even after the browser terminal is resized

**Phase to address:** Sandbox/Terminal (Dev 2) — wire resize handling in the same PR that implements the bidirectional terminal. It is invisible in the initial happy-path test (which uses a fixed-size window) but immediately visible in real use.

---

### Sandbox Pitfall 8: xterm.js Flow Control — WebSocket Buffer Overflow Discards Output

**What goes wrong:**
If the container produces output faster than the WebSocket can transmit (e.g., `cat` of a large file, a build command with verbose output, infinite loop printing to stdout), Socket.io's send buffer fills up. Socket.io drops messages when the buffer exceeds its limit. From the user's perspective, terminal output appears truncated or jumps over sections. The xterm.js internal buffer (50MB hardcoded limit) will discard any data beyond that limit silently.

Additionally, the non-blocking nature of WebSocket means Socket.io's `socket.emit()` never blocks — it queues data into the send buffer and returns immediately. There is no backpressure mechanism. Fast container output can exhaust Node.js heap memory before any single emit fails.

**Why it happens:**
The Docker attach/exec stream is a Node.js `Readable` — it produces data as fast as the container process writes. Piping it directly to `socket.emit()` without throttling creates an unbounded producer-consumer mismatch. The xterm.js flow control documentation explicitly warns that WebSocket transport has no native backpressure mechanism.

**How to avoid:**
- Pause the Docker attach stream when `socket.bufferedAmount` exceeds a threshold, and resume when the Socket.io buffer drains:
  ```typescript
  dockerStream.on('data', (chunk: Buffer) => {
    socket.emit('terminal:output', chunk.toString('utf8'));
    if (socket.conn.transport.writable === false) {
      dockerStream.pause();
      socket.conn.once('drain', () => dockerStream.resume());
    }
  });
  ```
- For one-shot execution (run button), accumulate output in a string buffer server-side and emit it in a single event on exec completion rather than streaming every chunk. This avoids flow control issues entirely for short-lived executions.
- Set a maximum output size per execution (e.g., 1MB). If the container produces more output, kill the exec, truncate, and emit a `[Output truncated]` message.
- In the Terminal React component, use xterm's `write` callback to detect when the terminal's write buffer is full and pause further input.

**Warning signs:**
- Terminal output appears to skip lines or jump to later output (dropped Socket.io messages)
- Executing `dd if=/dev/zero bs=1M count=100 | cat` causes the browser tab to become unresponsive
- Node.js server heap usage spikes during a verbose build command
- xterm.js console warning: "Write data discarded, use callbacks to enforce flow control"

**Phase to address:** Sandbox/Terminal (Dev 2). Flow control is a secondary concern after the terminal works, but should be addressed before the feature is declared production-ready.

---

### Sandbox Pitfall 9: Docker Socket Exposure and Container Escape

**What goes wrong:**
The Express server accesses the Docker daemon via the Unix socket `/var/run/docker.sock` (dockerode default). If the Express server runs as root, or if the server process is compromised, an attacker can use the Docker socket to:

1. Start a privileged container mounting the host filesystem (`docker run -v /:/host --privileged ubuntu chroot /host`)
2. Read environment variables from other containers (`docker inspect`)
3. Escape the sandbox by exploiting container weaknesses (runc CVE-2019-5736 class, CVE-2024-21626)

The sandbox images run user code. If the images are not hardened, malicious code can exploit kernel vulnerabilities to escape the container and reach the host.

**Why it happens:**
The Docker socket grants root-equivalent host access to any process that can connect to it. The Express server needs Docker access for the SandboxManager, but nothing prevents it from being abused if the server is compromised or if user input reaches Docker API calls unsanitized.

**How to avoid:**
- Run the Express server as a non-root user. The server user needs access to the Docker socket but not root. Add the user to the `docker` group: `usermod -aG docker expressuser`. In Docker Compose: `user: "1001:docker-gid"`.
- In dockerode `createContainer`, apply ALL of these security options:
  ```typescript
  {
    HostConfig: {
      Memory: 256 * 1024 * 1024,       // 256MB
      NanoCpus: 500_000_000,            // 0.5 CPU
      PidsLimit: 100,
      NetworkMode: 'none',              // no network access
      ReadonlyRootfs: true,             // immutable filesystem
      Tmpfs: { '/tmp': 'rw,noexec,nosuid,size=64m' }, // writable tmp
      SecurityOpt: [
        'no-new-privileges',            // prevent privilege escalation
        'seccomp=unconfined',           // or a custom seccomp profile
      ],
      CapDrop: ['ALL'],                 // drop all Linux capabilities
    },
    User: '1000:1000',                  // non-root user from sandbox image
  }
  ```
- Use `NetworkMode: 'none'` for all sandbox containers. User code must not be able to reach the host network, internal services (Postgres on 5432, Hocuspocus on 3001, Express on 3002), or the internet.
- Never pass user-supplied strings directly to `container.exec({ Cmd: [...] })`. The `Cmd` array is a process argument list, not a shell command — shell injection is not possible via the array form. However, if you reconstruct a shell command string (`bash -c "user input"`), injection becomes trivial.
- Use separate sandbox Docker images (`itecify/node-sandbox`, `itecify/python-sandbox`) that have non-root users pre-configured and no write access to the root filesystem.
- Keep the Docker socket inside the server process only. Never expose it to the frontend or pass container IDs to the client that could be used to make Docker API calls.

**Warning signs:**
- Container runs as root (`docker exec container_id whoami` returns `root`)
- Container has network access (`docker exec container_id curl example.com` succeeds)
- Express server process runs as root (visible in `ps aux` output)
- `SecurityOpt` is absent from `createContainer` calls in code review

**Phase to address:** Sandbox/Terminal (Dev 2) — security options must be in the initial `createContainer` call. Security hardening is not a later addition — it requires the sandbox images to be built with non-root users from the start.

---

### Sandbox Pitfall 10: Container Pool Pre-Warm — Image Not Pulled, Cold Start Blocks Server Startup

**What goes wrong:**
On server startup, the pool pre-warms 2 containers per language. If `itecify/node-sandbox` or `itecify/python-sandbox` images have not been built (e.g., a fresh developer checkout), dockerode's `createContainer` throws `No such image` and the pre-warm crashes. If this error is not caught and isolated, it can prevent the Express server from starting entirely, blocking all other functionality (REST API, AI events) because one Docker image is missing.

A second failure: if the sandbox images exist but are stale (e.g., the image was built 3 weeks ago and the Node.js version changed), the containers start successfully but execute with unexpected tool versions. There is no version check built into the pre-warm flow.

**Why it happens:**
Container image availability is a runtime precondition that is not enforced at install time. The monorepo's `npm install` does not build Docker images. A developer who forgets to run `npm run build:sandbox-images` has no failing import or TypeScript error — the failure happens at runtime on first `createContainer` call.

**How to avoid:**
- Wrap each pre-warm `createContainer` call in a try/catch. If the image is missing, log a clear error (`[SandboxPool] Image itecify/node-sandbox not found — run npm run build:sandbox-images`) and continue server startup with `pool.size = 0` for that language. The pool will attempt lazy creation on first request.
- Add a startup health check that calls `dockerode.getImage('itecify/node-sandbox').inspect()` before attempting pre-warm. Emit a structured warning if the image is absent.
- Add `npm run build:sandbox-images` as a step in `docker-compose.yml`'s `build` section so it runs automatically in the dev environment.
- In the sandbox test page (`/sandbox-test`), display an explicit error if the sandbox images are missing rather than timing out silently.
- Store pool pre-warm errors in the server state and expose them via a health endpoint (`GET /health`) so monitoring can detect misconfigured environments.

**Warning signs:**
- Server startup log contains "No such image" or "pull access denied"
- `/sandbox-test` page shows infinite loading without error message
- `docker images` on the dev machine shows no `itecify/*` images
- Pre-warm completes with 0 containers but no error is logged (silent failure)

**Phase to address:** Sandbox/Terminal (Dev 2) — the pre-warm implementation in `SandboxPool`. The missing-image path must be tested on a clean checkout before the feature is merged.

---

## Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| SQLite `:memory:` for Hocuspocus in dev | No file path configuration | All Y.Doc state lost on server restart; can't reproduce persistence bugs | Never — always use a file path, even in dev |
| Skip `ydoc.transact()` for AI writes | Simpler streaming code | Per-token observer events flood all clients; visible editor lag at 50+ tokens | Never for production AI writes |
| Hardcode `NEXTAUTH_SECRET` (v4 name) | Copy from old tutorials | AUTH_SECRET is silently ignored; all sessions fail to decrypt | Never |
| `docker run` without `--rm` or `autoRemove` | Simpler invocation | Stopped containers accumulate on disk; disk exhaustion after days of use | Never |
| `'use client'` on every component to avoid SSR errors | Eliminates SSR errors fast | Defeats App Router performance; defeats streaming RSC | Only as a temporary debugging step, not in final code |
| Single `tsconfig.json` at root without project references | Faster initial setup | `tsc --build` doesn't enforce build order; cross-package type errors are deferred | Acceptable in scaffold phase only; add project references before Phase 2 |
| Polling `dockerode.listContainers()` every second | Easy to implement | N×API calls grow linearly with active sessions; can overwhelm Docker daemon socket | Never — use event streams or a longer interval (60s) |
| `Tty: true` for all execs | Simpler code — no demux needed | Cannot separate stdout/stderr; stream end event unreliable; flow control broken | Only for interactive terminal attach, not for one-shot execution |
| `container.kill()` on exec timeout | One API call | Destroys entire container including bash session; negates pool pre-warming | Never — use `timeout` binary inside container |
| Static import of xterm at module level | Simpler code | Crashes Next.js server on startup with window undefined | Never — always dynamic import |
| `NetworkMode: 'bridge'` (Docker default) for sandboxes | Works out of the box | Sandbox code can reach host network and internal services | Never for production; bridge only acceptable for debugging |

---

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| NextAuth v5 + Hocuspocus | Pass `session.user.id` as token | Pass a signed/encrypted JWT; Hocuspocus `onAuthenticate` must call NextAuth `decode()` to verify it |
| Monaco + y-monaco | Call `new MonacoBinding(yText, model)` before model is ready | Wait for `editor.onDidCreateModel` or pass the model directly from `editor.getModel()` after editor mounts |
| Dockerode + Express | Call `container.start()` and immediately pipe exec output | Wait for `container.wait()` on start or use `container.inspect()` to confirm `Status === "running"` before exec |
| Socket.io + Next.js | Import `socket.io-client` in a Server Component | Only import in `'use client'` components; initialize inside `useEffect`, never at module level |
| Anthropic SDK + Socket.io | Emit every SSE token as a separate socket event | Buffer tokens and emit in batches (every 100ms) to avoid saturating the socket event queue |
| npm workspaces + TypeScript | Set `"paths"` in root tsconfig to resolve packages | Use proper `exports` in each package's package.json and set correct `moduleResolution` — paths are compile-time only |
| y-websocket awareness + React | Update React state on every awareness change | Use a ref or external store (Zustand); React state updates on every cursor move cause excessive re-renders |
| dockerode exec + TTY | Call `modem.demuxStream()` on a `Tty: true` exec stream | Only demux when `Tty: false`; with `Tty: true`, pipe the stream directly |
| xterm.js + Socket.io | Static import xterm in a `'use client'` component | Dynamic import with `ssr: false` wrapping the entire Terminal component |
| Container pool + async acquire | Check `pool.length > 0` then `await` before shift | Shift synchronously — any `await` between check and acquire is a race condition |
| putArchive + tar-stream | Omit `size` from tar entry header | Always set `size: buffer.length` explicitly; Docker's tar parser rejects entries with wrong sizes |
| xterm resize + Docker PTY | Resize xterm only in the browser | Also call `container.resize({ h, w })` on the server when terminal dimensions change |

---

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| Y.js observer called for every AI token insert | Editor lag spikes to 100ms+ during AI generation | Wrap AI writes in `ydoc.transact()` | At ~20 tokens/second (typical Claude streaming rate) |
| Awareness getStates() in React render | Entire editor subtree re-renders on any cursor move | Subscribe outside React render; use selector or memo | With 3+ concurrent users |
| Docker `exec` without stream cleanup | Memory leak in Node.js HTTP server; zombie streams | Always call `exec.inspect()` and destroy the stream on timeout | After ~10 exec calls per hour per session |
| Socket.io `io.emit()` for targeted events | All connected clients receive AI/sandbox output meant for one user | Use `socket.emit()` (targeted) or rooms keyed by project ID | Day one with two users in different projects |
| Hocuspocus broadcasting to all connections on a document | Large documents slow document sync for late-joiner clients | This is default Hocuspocus behavior; mitigate by not storing large binary data in Y.Doc | When Y.Doc binary size exceeds ~1MB |
| `docker stats` stream never closed | Slow memory accumulation in Node.js process | Call `stream.destroy()` after reading stats | After ~50 stat calls |
| Piping Docker stdout directly to socket.emit without throttle | Node.js heap spikes on verbose output; Socket.io drops messages | Add flow control — pause Docker stream when socket buffer is full | When container produces >1MB/s output |
| Creating new container per execution instead of pool reuse | 2–5 second cold start on every "Run" click | Pre-warm pool; return containers to pool after exec completes | Immediately visible to users |

---

## Security Mistakes

| Mistake | Risk | Prevention |
|---------|------|------------|
| Docker container run without `--no-new-privileges` and non-root user | Container breakout via SUID binaries (CVE-2024-21626 class) | Add `SecurityOpt: ["no-new-privileges"]` and `User: "1000:1000"` to dockerode `createContainer` options |
| Trusting user-supplied `documentName` in Hocuspocus `onAuthenticate` without validating against the database | User accesses another user's project document | In `onAuthenticate`, query Postgres to verify the requesting user has read access to the document name (projectId) |
| Passing the full NextAuth session token (with refresh token) as the Hocuspocus auth token | Refresh token leaks to frontend JavaScript | Extract only `userId` and `exp` into a short-lived JWT signed with `AUTH_SECRET` for Hocuspocus auth |
| No rate limiting on AI peer Socket.io events | A malicious user sends 1000s of `ai:request` events per second, triggering 1000s of Claude API calls | Add per-socket rate limiting middleware on the `ai:request` event |
| Docker sandbox with `--network=host` or no network isolation | Sandbox code can reach internal services (Postgres, Hocuspocus) | Always create sandbox containers with `NetworkMode: 'none'` |
| Executing user code without syscall filtering | Container escape via kernel exploits | Apply `SecurityOpt: ['no-new-privileges']` and `CapDrop: ['ALL']`; consider a custom seccomp profile |
| Using shell form `bash -c "user input"` in container.exec Cmd array | Shell injection — user code can escape the command and run arbitrary host commands | Use array form `Cmd: ['node', '/workspace/main.js']` — never concatenate user input into a shell string |
| /var/run/docker.sock accessible to sandbox containers | Sandbox code escapes by calling the Docker API directly | Never mount the Docker socket into sandbox containers; only the Express server process needs socket access |

---

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| Not signaling AI is writing to the document | Users type over AI output, causing jarring CRDT merges | Publish an `ai:writing` awareness state when AI begins writing; use it to show a visual indicator and optionally lock the affected file |
| Showing raw Docker exec stdout without ansi-to-html conversion | Terminal output is unreadable with escape sequences | Use xterm.js which handles ANSI natively — never use raw text display for terminal output |
| Reconnecting Hocuspocus silently | User types for 2 minutes offline thinking collaboration is live | Show a prominent "Reconnecting…" banner when `provider.status !== 'connected'` |
| Editor appears ready but Monaco workers not loaded | First syntax highlight / autocomplete request fails silently | Show a loading state until `editor.onDidChangeModelLanguage` fires and the language worker responds |
| Socket.io reconnect floods terminal with buffered output | User sees burst of hundreds of lines on reconnect | Buffer terminal output server-side per session; send only last N lines on reconnect |
| Terminal component destroyed on hide (tab switch) | xterm.js must reinitialize, losing scroll history | Use CSS `display: none` to hide the terminal, not React conditional rendering — preserve the instance |
| No sandbox:status feedback while container starts | User clicks "Run" and sees nothing for 2+ seconds | Emit `sandbox:status: 'creating'` immediately on Run click; update to `running` once exec begins |

---

## "Looks Done But Isn't" Checklist

- [ ] **Y.js Awareness Cleanup:** Confirm `provider.awareness.setLocalState(null)` is called on `beforeunload` and on React component unmount — verify by opening DevTools → Network, closing tab, and checking other clients see the cursor disappear within 1 second (not 30).
- [ ] **Monaco SSR:** Run `next build` and confirm zero "window is not defined" errors. Check that the editor chunk is absent from server-rendered HTML (`curl localhost:3000 | grep monaco` should return nothing).
- [ ] **Docker Container Cleanup:** Open a sandbox, close the browser tab, wait 5 seconds, run `docker ps` — no `sandbox-*` containers should be running.
- [ ] **SQLite Persistence:** Restart the Hocuspocus server, reconnect — document state must be identical to pre-restart. Verify `collab.db` file exists in the server directory (not `:memory:`).
- [ ] **NextAuth v5 Secret:** Remove `AUTH_SECRET` from `.env`, restart, attempt to sign in — must get an explicit error, not a silent failure. Restore the secret and confirm sign-in works.
- [ ] **Auth on Reconnect:** Sign in, leave the tab idle for 20 minutes, make an edit — collaboration must still work (tests the Hocuspocus token-as-function pattern).
- [ ] **Socket.io CORS:** Open `http://localhost:3000` in a different browser profile with no pre-existing session — Socket.io connection to port 3002 must succeed without CORS errors in the console.
- [ ] **Claude Stream Abort:** Trigger a Claude API call and immediately disconnect the Socket.io client — verify the ai-peer process does not keep the stream open (check with `--inspect` or a log statement in the abort handler).
- [ ] **npm Workspaces Cross-Package:** Import a type from `@itecify/shared/ai-types` in both the Next.js app and the Express server — `npm run build` (not just `tsc --noEmit`) must succeed without `ERR_PACKAGE_PATH_NOT_EXPORTED`.
- [ ] **xterm.js SSR:** Run `next build` — zero "window is not defined" errors. Confirm the terminal chunk is not in the SSR HTML.
- [ ] **putArchive files landed:** After `writeFiles()`, exec `ls -la /workspace` in the container — all expected files must be present with correct permissions.
- [ ] **TTY stream demux:** Run a command that produces stderr (e.g., `node -e "process.stderr.write('err')"`). Verify stderr appears in the terminal output — confirms demuxStream is working or TTY merging is correct.
- [ ] **Pool race condition:** Fire 10 concurrent `/run` requests — verify 10 different container IDs are allocated (no duplicates in logs).
- [ ] **Exec timeout:** Execute `node -e "while(true){}"` — verify the process is killed within 32 seconds (30s + 2s margin) and the terminal session survives.
- [ ] **Container network isolation:** Exec `curl example.com` inside a running sandbox — must fail with "network unreachable" or connection refused.
- [ ] **PTY resize:** Widen the terminal panel in the browser, then run `tput cols` inside the container — must match the new panel width, not 80.

---

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Awareness ghost cursors already in production | LOW | Deploy fix (awareness.setLocalState(null) on unload); existing ghosts clear within 30 seconds automatically |
| Monaco SSR crash in production build | MEDIUM | Add `dynamic(() => import(...), { ssr: false })` wrapper; redeploy — no data loss |
| Hocuspocus memory leak (doc not unloaded) | LOW | Restart Hocuspocus server; SQLite WAL mode preserves all document state; root fix requires upgrading to v3+ |
| Zombie Docker containers | LOW | Run `docker rm -f $(docker ps -q --filter name=sandbox-)` to clean up; implement registry and sweeper going forward |
| Y.Doc CRDT corruption from shared clientID | HIGH | Cannot repair corrupted Y.Doc — must delete from SQLite and start fresh for affected documents; prevention is the only remedy |
| Broken npm workspace TypeScript paths | MEDIUM | Update `exports` in shared package.json and rebuild — will surface type errors across all consumers that must be fixed individually |
| NextAuth v4 → v5 secret rotation | LOW | Set `AUTH_SECRET` alongside old `NEXTAUTH_SECRET` during transition; all existing sessions invalidated (users re-login once) |
| Claude stream hang in production | LOW | Restart ai-peer service; implement AbortController watchdog in same deploy |
| xterm.js SSR crash | LOW | Wrap in `next/dynamic` with `ssr: false`; redeploy — no state loss |
| putArchive tar rejection | LOW | Fix tar entry header (`size` field, `gid` value); redeploy — no state loss |
| Pool race condition (double acquire) | MEDIUM | Remove `await` between pool availability check and shift; single-threaded Node.js makes synchronous shift atomic |
| Container network not isolated | HIGH | Add `NetworkMode: 'none'` to `createContainer` calls; requires container recreation — any running containers must be stopped and replaced |

---

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| Y.js awareness memory leak | Phase: Editor/Collab (Dev 1) | Confirm cursor disappears in <2s after tab close |
| Monaco SSR crash | Phase: Scaffold (Day 1, Dev 1) | `next build` produces zero SSR errors |
| Hocuspocus auth reconnect failure | Phase: Editor/Collab (Dev 1) | 20-minute idle test: edits still sync after reconnect |
| Hocuspocus SQLite doc not unloaded | Phase: Editor/Collab (Dev 1) | Load test: RSS memory stable after 10 clients disconnect |
| Docker zombie containers | Phase: Sandbox (Dev 2) | Close browser mid-session: `docker ps` shows zero sandbox containers |
| Y.Doc CRDT corruption from AI clientID | Phase: AI Integration (Dev 3) | Two AI responses in quick succession: no cursor jumps, no diverged state |
| npm workspaces TypeScript resolution | Phase: Scaffold (Day 1, all devs) | `npm run build` in CI without `tsc --noEmit` shortcut |
| NextAuth v5 breaking changes | Phase: Scaffold (Day 1, Dev 1) | Remove AUTH_SECRET: explicit error. 20-min idle: session still valid |
| Socket.io / Hocuspocus CORS + auth | Phase: Integration (all devs) | Connect from fresh browser profile: zero CORS errors in console |
| Claude stream hang | Phase: AI Integration (Dev 3) | Disconnect Socket.io mid-stream: stream aborts within 10 seconds |
| dockerode TTY/non-TTY stream mismatch | Phase: Sandbox (Dev 2, first exec PR) | stderr output in separate channel; stream end fires reliably |
| putArchive tar rejection | Phase: Sandbox (Dev 2, writeFiles) | `ls /workspace` shows expected files after putArchive |
| Container pool race condition | Phase: Sandbox (Dev 2, SandboxPool) | 10 concurrent requests → 10 unique container IDs |
| xterm.js SSR crash | Phase: Sandbox (Dev 2, Terminal component) | `next build` zero SSR errors |
| Socket.io ghost connections / memory leak | Phase: Sandbox (Dev 2, connection handler) | Page reload ×10: `docker ps` count stable |
| Exec timeout not killing process | Phase: Sandbox (Dev 2, executeWithTimeout) | `sleep 60` terminates in 32s; terminal session survives |
| PTY resize not propagated | Phase: Sandbox (Dev 2, terminal wiring) | `tput cols` matches browser terminal width |
| WebSocket buffer overflow / flow control | Phase: Sandbox (Dev 2, polish) | `cat /dev/urandom` does not crash browser tab |
| Docker socket exposure / container escape | Phase: Sandbox (Dev 2, createContainer) | `whoami` in container returns non-root; `curl example.com` fails |
| Pool pre-warm image missing | Phase: Sandbox (Dev 2, SandboxPool init) | Server starts with clear error message when images absent |

---

## Sources

- [y-websocket issue #47 — WSSharedDoc memory leak (Awareness not destroyed)](https://github.com/yjs/y-websocket/issues/47)
- [Hocuspocus issue #846 — Memory leak in direct connection (doc not unloaded)](https://github.com/ueberdosis/hocuspocus/issues/846)
- [Hocuspocus issue #566 — v2 will not reauthenticate upon reconnect](https://github.com/ueberdosis/hocuspocus/issues/566)
- [vercel/next.js issue #72613 — Monaco Editor + Turbopack dynamic imports (resolved)](https://github.com/vercel/next.js/issues/72613)
- [dockerode issue #422 — demuxStream end event not firing](https://github.com/apocas/dockerode/issues/422)
- [dockerode issue #534 — exec stream end event not emitting](https://github.com/apocas/dockerode/issues/534)
- [dockerode issue #466 — demuxStream with custom streams](https://github.com/apocas/dockerode/issues/466)
- [dockerode issue #535 — putArchive unexpected EOF](https://github.com/apocas/dockerode/issues/535)
- [dockerode issue #240 — putArchive doesn't work](https://github.com/apocas/dockerode/issues/240)
- [cgmartin/node-tar-dockerode-repro — tar-stream GID=0 header issue](https://github.com/cgmartin/node-tar-dockerode-repro)
- [dockerode issue #214 — Stop/remove container on node process exit](https://github.com/apocas/dockerode/issues/214)
- [dockerode issue #322 — Kill exec](https://github.com/apocas/dockerode/issues/322)
- [xterm.js Flow Control documentation](https://xtermjs.org/docs/guides/flowcontrol/)
- [xterm.js issue #1914 — Terminal resize roundtrip race condition](https://github.com/xtermjs/xterm.js/issues/1914)
- [xterm.js issue #4841 — FitAddon resizes incorrectly](https://github.com/xtermjs/xterm.js/issues/4841)
- [vercel/next.js discussion #56241 — xterm.js not working with Next.js](https://github.com/vercel/next.js/discussions/56241)
- [Socket.io issue #3477 — Memory leak](https://github.com/socketio/socket.io/issues/3477)
- [Socket.io commit f223178 — Prevent socket from joining room after disconnection](https://github.com/socketio/socket.io/commit/f223178eb655a7713303b21a78f9ef9e161d6458)
- [Socket.io Memory Usage documentation](https://socket.io/docs/v4/memory-usage/)
- [Docker Resource Constraints documentation](https://docs.docker.com/engine/containers/resource_constraints/)
- [Docker Seccomp security profiles documentation](https://docs.docker.com/engine/security/seccomp/)
- [OWASP Docker Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Docker_Security_Cheat_Sheet.html)
- [Quarkslab — Why is exposing the Docker socket a bad idea?](https://blog.quarkslab.com/why-is-exposing-the-docker-socket-a-really-bad-idea.html)
- [ThinhDA — Building Real-Time Developer Sandboxes with Docker and WebSockets](https://thinhdanggroup.github.io/realtime-developer-sandbox/)
- [Dominik Köhler — Bulletproof Docker Sandbox for Untrusted Code](https://medium.com/@dkoehler-dev/my-bulletproof-docker-sandbox-for-running-untrusted-code-7b2180502d27)
- [Auth.js v5 Migration Guide](https://authjs.dev/getting-started/migrating-to-v5)
- [Auth.js Edge Compatibility Guide](https://authjs.dev/guides/edge-compatibility)
