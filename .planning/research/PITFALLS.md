# Pitfalls Research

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

---

## Security Mistakes

| Mistake | Risk | Prevention |
|---------|------|------------|
| Docker container run without `--no-new-privileges` and non-root user | Container breakout via SUID binaries (CVE-2024-21626 class) | Add `SecurityOpt: ["no-new-privileges"]` and `User: "1000:1000"` to dockerode `createContainer` options |
| Trusting user-supplied `documentName` in Hocuspocus `onAuthenticate` without validating against the database | User accesses another user's project document | In `onAuthenticate`, query Postgres to verify the requesting user has read access to the document name (projectId) |
| Passing the full NextAuth session token (with refresh token) as the Hocuspocus auth token | Refresh token leaks to frontend JavaScript | Extract only `userId` and `exp` into a short-lived JWT signed with `AUTH_SECRET` for Hocuspocus auth |
| No rate limiting on AI peer Socket.io events | A malicious user sends 1000s of `ai:request` events per second, triggering 1000s of Claude API calls | Add per-socket rate limiting middleware on the `ai:request` event |
| Docker sandbox with `--network=host` or no network isolation | Sandbox code can reach internal services (Postgres, Hocuspocus) | Always create a dedicated Docker network for sandboxes with `--network=none` or a isolated bridge network |
| Executing user code without syscall filtering | Container escape via kernel exploits | Apply seccomp profile; use `SecurityOpt: ["seccomp=profile.json"]` or `--security-opt seccomp=default` |

---

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| Not signaling AI is writing to the document | Users type over AI output, causing jarring CRDT merges | Publish an `ai:writing` awareness state when AI begins writing; use it to show a visual indicator and optionally lock the affected file |
| Showing raw Docker exec stdout without ansi-to-html conversion | Terminal output is unreadable with escape sequences | Use `ansi_up` or `xterm.js` (already in stack) which handles ANSI natively |
| Reconnecting Hocuspocus silently | User types for 2 minutes offline thinking collaboration is live | Show a prominent "Reconnecting…" banner when `provider.status !== 'connected'` |
| Editor appears ready but Monaco workers not loaded | First syntax highlight / autocomplete request fails silently | Show a loading state until `editor.onDidChangeModelLanguage` fires and the language worker responds |
| Socket.io reconnect floods terminal with buffered output | User sees burst of hundreds of lines on reconnect | Buffer terminal output server-side per session; send only last N lines on reconnect |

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

---

## Sources

- [y-websocket issue #47 — WSSharedDoc memory leak (Awareness not destroyed)](https://github.com/yjs/y-websocket/issues/47)
- [y-websocket issue #24 — Disconnects and reconnects every 30 seconds](https://discuss.yjs.dev/t/problem-with-y-websocket-disconnecting-and-connecting-every-30-seconds/2261)
- [Yjs Awareness Documentation — 30-second offline timeout](https://docs.yjs.dev/api/about-awareness)
- [Hocuspocus issue #846 — Memory leak in direct connection (doc not unloaded)](https://github.com/ueberdosis/hocuspocus/issues/846)
- [Hocuspocus issue #566 — v2 will not reauthenticate upon reconnect](https://github.com/ueberdosis/hocuspocus/issues/566)
- [Hocuspocus issue #813 — "authentication token required" false positive](https://github.com/ueberdosis/hocuspocus/issues/813)
- [Hocuspocus SQLite extension documentation](https://tiptap.dev/docs/hocuspocus/server/extensions/sqlite)
- [vercel/next.js issue #72613 — Monaco Editor + Turbopack dynamic imports (resolved)](https://github.com/vercel/next.js/issues/72613)
- [react-monaco-editor issue #271 — Not working with Next.js](https://github.com/react-monaco-editor/react-monaco-editor/issues/271)
- [dockerode issue #166 — Memory leak and thousands of processes spawned](https://github.com/apocas/dockerode/issues/166)
- [Auth.js v5 Migration Guide](https://authjs.dev/getting-started/migrating-to-v5)
- [Auth.js Edge Compatibility Guide](https://authjs.dev/guides/edge-compatibility)
- [NextAuth.js cookie name change — session-token prefix change](https://medium.com/@sajvanleeuwen/migrating-from-nextauth-v4-to-auth-js-v5-without-logging-out-users-c7ac6bbb0e51)
- [Socket.io CORS documentation](https://socket.io/docs/v4/handling-cors/)
- [anthropic-sdk-typescript issue #867 — Streaming idle timeout (open)](https://github.com/anthropics/anthropic-sdk-typescript/issues/867)
- [anthropic-sdk-typescript issue #842 — Streaming interrupted mid-transmission](https://github.com/anthropics/anthropic-sdk-typescript/issues/842)
- [Yjs FAQ — clientID collision warning](https://docs.yjs.dev/api/faq)
- [microsoft/TypeScript issue #54359 — exports field not resolved with workspaces/symlinks](https://github.com/microsoft/TypeScript/issues/54359)
- [npm workspaces + TypeScript project references guide](https://medium.com/@cecylia.borek/setting-up-a-monorepo-using-npm-workspaces-and-typescript-project-references-307841e0ba4a)
- [Docker security — no-new-privileges and seccomp](https://github.com/OWASP/CheatSheetSeries/blob/master/cheatsheets/Docker_Security_Cheat_Sheet.md)
- [CVE-2024-21626 — runC container escape via PR_SET_NO_NEW_PRIVS](https://www.aikido.dev/blog/container-privilege-escalation)

---
*Pitfalls research for: iTECify — real-time collaborative AI-powered coding sandbox*
*Researched: 2026-03-28*
