# Pitfalls Research

**Domain:** Real-time collaborative AI-powered coding sandbox — v1.1 Collaborative Editor Core (Hocuspocus, Y.js, Monaco, NextAuth v5, presence)
**Researched:** 2026-03-28
**Confidence:** HIGH (issues verified against official GitHub issue trackers, Auth.js migration guide, Hocuspocus docs, and Yjs documentation)

---

## Critical Pitfalls

### Pitfall 1: Hocuspocus Auth Fails Silently on Reconnect — Users Locked Out After Idle

**What goes wrong:**
Hocuspocus (pre-v3) has a confirmed bug where after a server-side idle timeout the connection closes with code 4401. On the subsequent WebSocket reconnect, `HocuspocusProvider` retains `isAuthenticated: true` from the prior session and does not re-send the auth token. The server rejects the unauthenticated connection, logs "An authentication token is required, but you didn't send one… Won't try again," and the user is silently locked out. Simultaneously, the token-expiry close code 4401 is also emitted for non-authentication events (e.g., idle timeout), making the error message misleading and masking the actual cause.

Furthermore, NextAuth v5 (Auth.js) encrypts its JWTs with AES-256-GCM (JWE, not JWS). If you attempt to verify the token passed to Hocuspocus's `onAuthenticate` hook using `jsonwebtoken.verify()` or `jose.jwtVerify()`, the verification will always fail because those libraries expect a signed JWT (JWS), not an encrypted envelope (JWE). The correct approach is to call NextAuth's own `decode()` function.

**Why it happens:**
The `HocuspocusProvider` authentication state machine does not reset `isAuthenticated` when a new WebSocket connection is established after a server-side timeout. Additionally, developers copy-paste `jwt.verify(token, secret)` patterns without reading the Auth.js v5 docs which document the JWE format explicitly.

**How to avoid:**
- Pin `@hocuspocus/server` and `@hocuspocus/provider` to v3+.
- Pass `token` as an async function so it is re-evaluated on every reconnect, not as a static string:
  ```typescript
  new HocuspocusProvider({
    url: 'ws://localhost:3001',
    name: documentName,
    token: async () => {
      const session = await getSession(); // re-fetched every connect
      return session?.accessToken ?? '';
    },
  });
  ```
- In `onAuthenticate` on the server, decode using NextAuth's `decode()`:
  ```typescript
  import { decode } from 'next-auth/jwt';
  const payload = await decode({ token, secret: process.env.AUTH_SECRET! });
  if (!payload) throw new Error('Unauthorized');
  ```
- Add an explicit `onClose` handler on the provider to detect code 4401 and force a session refresh before reconnecting.

**Warning signs:**
- Users see "collaboration disconnected" that never recovers after leaving a tab idle 15+ minutes
- Console shows "An authentication token is required, but you didn't send one" even though a token is configured
- `onAuthenticate` always throws when the token is valid (indicates JWE/JWS mismatch)

**Phase to address:** Hocuspocus server phase (Dev 1). Auth must be wired correctly in the initial Hocuspocus integration — retrofitting it after routes and awareness are built touches every connection path.

---

### Pitfall 2: NextAuth v5 Silent Session Failures — Wrong Env Var, Wrong Cookie Name, Edge Runtime Crash

**What goes wrong:**
Three silent failures strike developers applying v4 knowledge to v5:

1. **NEXTAUTH_SECRET set, AUTH_SECRET not set**: v5 only reads `AUTH_SECRET`. Sessions are created but cannot be decrypted, producing instant signed-out state with no error message. `[auth][error] JWTDecryptionFailed` only appears in server logs, not the browser.
2. **Session cookie name changed**: v4 used `next-auth.session-token`; v5 uses `authjs.session-token`. Any middleware or cookie logic reading the old name gets no session silently.
3. **Prisma adapter in middleware crashes Edge Runtime**: `@auth/prisma-adapter` generates Node.js-specific bindings. Importing it in `middleware.ts` (which runs on the Next.js Edge Runtime by default) produces `TypeError: PrismaClient is unable to run in Edge Runtime` — but only at runtime, not during `tsc`.

**Why it happens:**
Auth.js v5 is a ground-up rewrite with different env var names, a new unified `auth()` API, and strict edge/node runtime separation. Copy-pasting v4 patterns from tutorials or Stack Overflow omits all of these changes.

**How to avoid:**
- Set `AUTH_SECRET` (not `NEXTAUTH_SECRET`) in `.env.example` from day one. Add a server startup assertion that throws if `AUTH_SECRET` is absent.
- Use the **split-configuration pattern** to satisfy the Edge Runtime constraint:
  - `apps/web/auth.config.ts`: plain config object — providers only, no adapter, no database access
  - `apps/web/auth.ts`: imports config + Prisma adapter, calls `NextAuth()`, exports `{ handlers, auth, signIn, signOut }`
  - `apps/web/middleware.ts`: imports ONLY from `auth.config.ts`
- Replace all v4 access patterns:
  - `getServerSession()` → `auth()` in Server Components
  - `getSession()` → `auth()` in Route Handlers
  - `useSession()` is unchanged in Client Components
- Use `@auth/prisma-adapter` (not `@next-auth/prisma-adapter` — different package scope).
- Set `AUTH_URL` explicitly in production even though it is optional in dev.

**Warning signs:**
- `useSession()` returns `status: "unauthenticated"` immediately after successful GitHub OAuth sign-in
- GitHub OAuth callback redirects correctly but session is null on the next request
- `[auth][error] JWTDecryptionFailed` in server logs
- `middleware.ts` build fails with "PrismaClient is not a constructor" in the Edge Runtime

**Phase to address:** Auth phase (Dev 1, early). Auth must be wired before any protected route is created — fixing the split-config pattern after server components and route handlers exist requires touching every file that calls `auth()`.

---

### Pitfall 3: Monaco Editor Crashes Next.js App Router Build — SSR + Web Workers

**What goes wrong:**
Monaco Editor (and `@monaco-editor/react`) accesses `window`, `navigator`, and spawns Web Workers during module initialization. In Next.js App Router, all components render server-side unless explicitly marked `'use client'`. Importing Monaco anywhere that executes server-side produces `ReferenceError: window is not defined` at build time or startup, halting the entire Next.js server.

A secondary problem: with Turbopack (the default bundler flag in Next.js 15 when `--turbopack` is used), Monaco's truly dynamic `import(\`${url}\`)` calls cannot be statically analyzed and produce "Module not found" errors. This was tracked in vercel/next.js #72613. Even without Turbopack, `y-websocket` accesses `window` at module level, so it must also be behind a dynamic import.

**Why it happens:**
Next.js App Router prerendering runs even `'use client'` component code on the server once (for the initial HTML). Monaco assumes a browser at import time, not just at render time. Forgetting `ssr: false` in the dynamic import is the single most common mistake.

**How to avoid:**
- Use `next/dynamic` with `{ ssr: false }` for all Monaco-related components:
  ```typescript
  const EditorPanel = dynamic(() => import('@/components/editor/EditorPanel'), { ssr: false });
  ```
- The dynamic import target must be a dedicated `'use client'` file that contains ALL Monaco and y-websocket imports inside it. Do NOT re-export Monaco from any file that could be imported by a Server Component.
- Use `@monaco-editor/react` rather than raw `monaco-editor` — it handles loader complexity.
- Do NOT use `--turbopack` until the Turbopack/Monaco dynamic import fix (post PR #79153) is confirmed stable in your Next.js version.
- Keep `y-websocket` and `yjs` imports inside the same client-only file as Monaco — they also access browser globals.

**Warning signs:**
- `ReferenceError: window is not defined` in server logs at startup
- `ReferenceError: navigator is not defined` during `next build`
- "Module not found" errors for Monaco worker paths when Turbopack is active
- `next build` succeeds but `next start` crashes (indicates the SSR guard was applied in the wrong place)

**Phase to address:** Editor phase (Dev 1, first commit). The `'use client'` boundary and `dynamic()` import must be in the very first commit that introduces the editor component — not added later.

---

### Pitfall 4: React + Y.js Synchronization Loop — Infinite Re-Renders from YArray Observer

**What goes wrong:**
When Y.js observers are connected directly to React state setters, a synchronization loop forms: user action → React updates state → state change writes to Y.js shared type → Y.js fires observer → observer updates React state → React re-renders → repeat. This is especially acute for the file tree (`Y.Array<FileNode>`): every remote insert or delete fires the `fileTree.observe()` callback, which calls `setFileTree(fileTree.toArray())`, which triggers a full re-render of the file tree sidebar, which causes the selection state to reset — visually flashing the UI on every remote collaborator's keystroke.

A related but distinct problem: using `fileTree.observeDeep()` to detect changes to nested FileNode objects (e.g., file rename) — but `observeDeep` fires on ALL descendant changes, not just direct children. Without filtering by `event.transaction.origin`, a single file rename generates cascading observer calls.

**Why it happens:**
Developers familiar with React state management apply the `useState` + `useEffect` pattern directly to Y.js shared types. The Y.js observer is a reactive primitive designed to update external systems, but plugging it directly into React's reconciliation loop causes the two reactive systems to fight each other.

**How to avoid:**
- Store Y.js shared types in a `useRef`, not `useState`. Derive display data in render from the ref, not from a Y.js-driven state variable:
  ```typescript
  const fileTreeRef = useRef(doc.getArray<FileNode>('fileTree'));
  const [renderCount, forceUpdate] = useReducer(x => x + 1, 0);

  useEffect(() => {
    const observer = () => forceUpdate();
    fileTreeRef.current.observe(observer);
    return () => fileTreeRef.current.unobserve(observer);
  }, []);
  // In render: fileTreeRef.current.toArray()
  ```
- For awareness state (cursors), never put `awareness.getStates()` result into React state on every update. Use a ref and subscribe to `awareness.on("update")` with the same `forceUpdate` pattern.
- Filter observers by transaction origin to prevent responding to your own writes:
  ```typescript
  fileTree.observe(event => {
    if (event.transaction.origin === 'local-user') return; // skip own writes
    forceUpdate();
  });
  ```
- Wrap all file tree CRUD mutations in `doc.transact(() => { ... }, 'local-user')` so they carry the origin tag.

**Warning signs:**
- File tree flickers or resets selection whenever a remote collaborator types
- React DevTools Profiler shows file tree component re-rendering at 60fps during remote editing
- `Maximum update depth exceeded` error in React console (confirms the loop has formed)
- `fileTree.observe()` fires twice per local mutation (indicates you forgot the `ydoc.transact` origin tag)

**Phase to address:** File tree phase (Dev 1). Establish the ref-based observer pattern in the first file tree PR and apply it consistently to all Y.js shared type subscriptions, including awareness.

---

### Pitfall 5: Y.js Awareness States Never Cleaned Up — Ghost Cursors + Server Memory Leak

**What goes wrong:**
When a browser tab closes or a network connection drops without a clean WebSocket teardown, the Y.js awareness state for that client remains active on all other peers for up to 30 seconds. In iTECify, this means floating ghost cursors in the Monaco editor. On the Hocuspocus server, if `awareness.destroy()` is never called, the Awareness instance holds the Y.Doc reference alive in memory indefinitely, confirmed in y-websocket issue #47.

The multi-cursor styling problem is separate but related: by default, all remote cursors share the same CSS class. Without injecting per-`clientId` styles dynamically, all remote cursors render identically — no name tooltip, same color — making multi-user presence useless.

**Why it happens:**
Awareness has no state vector and relies purely on a 30-second timeout before marking remote clients offline. The React component unmounting without calling `provider.awareness.setLocalState(null)` is a routine oversight. The per-user cursor styling requires dynamic `<style>` injection that is non-obvious from the y-monaco README.

**How to avoid:**
- On component unmount AND on `beforeunload`:
  ```typescript
  useEffect(() => {
    const handleUnload = () => provider.awareness.setLocalState(null);
    window.addEventListener('beforeunload', handleUnload);
    return () => {
      provider.awareness.setLocalState(null);
      window.removeEventListener('beforeunload', handleUnload);
      provider.destroy();
    };
  }, [provider]);
  ```
- On mount, set the local awareness state with `user` and `cursor` fields immediately:
  ```typescript
  provider.awareness.setLocalStateField('user', {
    name: session.user.name,
    color: generateUserColor(session.user.id),
  });
  ```
- For per-user cursor coloring, listen to `awareness.on("update")` and inject CSS rules:
  ```typescript
  awareness.on('update', () => {
    const states = awareness.getStates();
    states.forEach((state, clientId) => {
      if (!state.user) return;
      injectStyle(`
        .yRemoteSelection-${clientId} { background-color: ${state.user.color}40; }
        .yRemoteSelectionHead-${clientId} { border-color: ${state.user.color}; }
      `);
    });
  });
  ```
- Use Hocuspocus v3+ which includes the Awareness destroy-on-document-destroy fix.

**Warning signs:**
- Cursor decorations linger after a user closes their tab (persisting > 30s = destroy() not called)
- All remote cursors show same color or no name label (indicates missing awareness state injection)
- Hocuspocus server memory grows steadily during dev session without declining after users disconnect
- Node.js `--inspect` heap snapshot shows growing `Map` entries with `WSSharedDoc` keys

**Phase to address:** Presence/awareness phase (Dev 1). Cursor cleanup and per-user styling must be implemented in the same PR that introduces awareness cursor rendering — not after.

---

### Pitfall 6: Hocuspocus SQLite Persistence — Document Not Unloaded, Wrong Uint8Array Returned

**What goes wrong:**
Two independent SQLite persistence bugs:

1. **Memory leak on write failure**: When the SQLite extension's `storeDocument` hook throws (e.g., SQLite SQLITE_BUSY write lock contention under concurrent saves), the document is NOT unloaded from Hocuspocus's in-memory `documents` Map. Documents accumulate in server RAM even after all clients disconnect. Tracked in Hocuspocus issue #846, fixed in v3.

2. **Duplicate content on document load**: The Database extension's `fetch()` callback must return the raw `Uint8Array` that was stored by `store()` — exactly as-is. If you reconstruct a `Y.Doc` from the binary and return `Y.encodeStateAsUpdate(newDoc)`, you create a new document history. When Hocuspocus merges this with the existing in-memory document, content duplicates on every server restart.

**Why it happens:**
The first bug is a Hocuspocus v2 defect, fixed in v3. The second happens because developers try to "validate" the stored binary by decoding it through a Y.Doc before returning — but Y.js update encoding is not idempotent when applied twice.

**How to avoid:**
- Use `@hocuspocus/extension-sqlite` v3+ (includes the memory leak fix from PR #895).
- Configure SQLite with WAL mode to reduce SQLITE_BUSY frequency:
  ```typescript
  // In the onListen hook:
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  ```
- In the `fetch()` callback, return the raw Uint8Array from storage with zero transformation:
  ```typescript
  fetch: async ({ documentName }) => {
    const row = db.prepare('SELECT data FROM documents WHERE name = ?').get(documentName);
    return row ? (row.data as Uint8Array) : null; // never create a new Y.Doc here
  },
  ```
- Never use in-memory SQLite (`:memory:`) — it wipes all Y.Doc state on server restart with no warning.
- Add a server-side cleanup interval that scans for documents with zero connections as a safety net: `server.documents.delete(name)` on zero-client documents.

**Warning signs:**
- Hocuspocus process RSS memory grows steadily during dev session without declining after users leave
- Document content duplicates on page reload after server restart (indicates fetch() reconstruction bug)
- SQLite write errors in Hocuspocus logs during concurrent user sessions
- `collab.db` file does not exist in server directory (indicates `:memory:` was accidentally used)

**Phase to address:** Hocuspocus persistence phase (Dev 1). WAL mode and the correct `fetch()` implementation must be in the initial persistence PR — retroactively fixing duplicate content requires wiping the SQLite database.

---

### Pitfall 7: Session Not Ready When WebSocket Initializes — Undefined Token Race Condition

**What goes wrong:**
In Next.js App Router, the NextAuth session is loaded asynchronously via `useSession()`. If the editor component mounts before the session is ready (status === "loading"), `HocuspocusProvider` initializes with `token: undefined`. Even with the token-as-function pattern, if the async function resolves to an empty string before the session loads, Hocuspocus's `onAuthenticate` hook throws and closes the connection. The provider then enters its backoff-and-retry loop, firing multiple reconnect attempts that each fail — filling the console with auth errors and causing the editor to appear broken until the session arrives.

This is compounded by React Strict Mode (enabled by default in Next.js 15): in development, every component mounts, unmounts, and remounts. A WebSocket without a proper cleanup function in `useEffect` creates an orphaned connection on the first mount that the second mount cannot interact with.

**Why it happens:**
Developers initialize WebSocket providers at the top of a component's render or in a `useEffect` without guarding on `session.status === 'authenticated'`. The Strict Mode double-mount issue goes undetected because it only occurs in development and orphaned connections do not produce visible errors.

**How to avoid:**
- Gate the `HocuspocusProvider` initialization on session readiness:
  ```typescript
  useEffect(() => {
    if (status !== 'authenticated' || !session) return;
    const provider = new HocuspocusProvider({ ... });
    return () => provider.destroy(); // critical: cleanup on unmount
  }, [status, session]);
  ```
- The `return () => provider.destroy()` cleanup is required for correct Strict Mode behavior. Without it, Strict Mode creates two providers that both write to the same Y.Doc, causing visible duplicate cursor renders.
- Do NOT pass `token` as a string computed at component render time — it will be evaluated before the session is ready. Use the async function form.
- Show a loading state (or null) for the editor component while `status === 'loading'` to avoid mounting MonacoBinding without a valid provider.

**Warning signs:**
- Console shows rapid auth error → reconnect → auth error loop on page load
- Two cursor decorations appear for the local user (Strict Mode double-mount with missing cleanup)
- Editor appears briefly then reloads on every dev-mode navigation (provider not destroyed on unmount)
- Network tab shows multiple simultaneous WebSocket connections to port 3001 (orphaned providers)

**Phase to address:** Editor integration phase (Dev 1). The session-guard pattern must be in the first PR connecting the editor to Hocuspocus — adding it retroactively while debugging requires understanding the full component lifecycle.

---

### Pitfall 8: npm Workspaces TypeScript Resolution — Types Pass, Runtime Crashes

**What goes wrong:**
TypeScript resolves `@itecify/shared` correctly at type-check time via workspace symlinks. At runtime, Node.js uses the `exports` field in `package.json` to determine what can be imported. If `packages/shared/package.json` lacks explicit subpath entries, importing `@itecify/shared/yjs-schema` produces `ERR_PACKAGE_PATH_NOT_EXPORTED` at server startup — even though `tsc --noEmit` reported zero errors. This is tracked in microsoft/TypeScript #54359.

Additionally, if `"moduleResolution": "node"` (legacy) is set instead of `"bundler"` or `"node16"`, TypeScript ignores the `exports` field entirely, masking the runtime/compile-time mismatch until the process crashes.

**Why it happens:**
The TypeScript compiler and the Node.js runtime use different module resolution algorithms. Legacy `"moduleResolution": "node"` predates the `exports` field and ignores it. The scaffolded monorepo already uses a root `tsconfig.json` — but the resolution setting may have been left at the default.

**How to avoid:**
- In `packages/shared/package.json`, declare explicit `exports` for every entry point:
  ```json
  {
    "exports": {
      ".": { "types": "./src/index.ts", "default": "./src/index.ts" },
      "./yjs-schema": { "types": "./src/yjs-schema.ts", "default": "./src/yjs-schema.ts" },
      "./socket-events": { "types": "./src/socket-events.ts", "default": "./src/socket-events.ts" },
      "./ai-types": { "types": "./src/ai-types.ts", "default": "./src/ai-types.ts" },
      "./constants": { "types": "./src/constants.ts", "default": "./src/constants.ts" }
    }
  }
  ```
- Set `"moduleResolution": "bundler"` for the Next.js app and `"moduleResolution": "node16"` for server packages.
- Run `npm run build` (full compile) in CI, not just `tsc --noEmit` — the `build` command catches runtime resolution errors that `noEmit` misses.
- Do not use `compilerOptions.paths` as a substitute for `exports` — paths are TypeScript-only.

**Warning signs:**
- `ERR_PACKAGE_PATH_NOT_EXPORTED` in server logs on startup, not during `tsc`
- `tsc --noEmit` passes but `node dist/server.js` crashes immediately
- One developer's editor shows no type errors but another's shows "Cannot find module" (inconsistent `moduleResolution`)

**Phase to address:** Scaffold validation (Day 1). The `exports` map and `moduleResolution` settings must be established before any cross-package imports are written — retroactively fixing requires touching every import in the monorepo.

---

## Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| SQLite `:memory:` for Hocuspocus in dev | No file path configuration needed | All Y.Doc state lost on server restart; impossible to reproduce persistence bugs | Never — always use a file path, even in dev |
| Static string for Hocuspocus `token` param | Simpler provider constructor | Token not refreshed on reconnect; silent auth failures after idle timeout | Never in production; acceptable only for unit testing with a fixed test token |
| Calling `setFileTree(fileTree.toArray())` directly in Y.js observer | Simple React state pattern | Sync loop with every remote edit; selection state resets; 60fps re-renders | Never — always use the ref + forceUpdate pattern |
| `NEXTAUTH_SECRET` env var (v4 name) | Copy from old tutorials | Silent session decryption failure; no error message to debug | Never |
| `next/dynamic` without `{ ssr: false }` for Monaco | Slightly faster initial load metric | `window is not defined` crash in server rendering | Never |
| Skip provider.destroy() in useEffect cleanup | Simpler code | Orphaned WebSocket connections in Strict Mode dev; memory accumulation | Never |
| Returning reconstructed Y.Doc from Hocuspocus fetch() | Feels like "validation" | Content duplication on every server restart | Never |

---

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| NextAuth v5 + Hocuspocus `onAuthenticate` | `jwt.verify(token, secret)` — expects JWS signature | `decode({ token, secret: process.env.AUTH_SECRET })` from `next-auth/jwt` — decrypts JWE |
| Monaco + y-monaco + awareness | Skip per-clientId CSS injection | Listen to `awareness.on("update")` and inject `.yRemoteSelection-${clientId}` styles dynamically |
| Monaco + Next.js 15 | Import `@monaco-editor/react` in a Server Component | `next/dynamic(() => import(...), { ssr: false })` in a dedicated `'use client'` file |
| HocuspocusProvider + useSession() | Initialize provider before session is authenticated | Guard with `if (status !== 'authenticated') return` inside `useEffect` |
| YArray file tree + React | `useState` + observe callback | `useRef` + `forceUpdate` reducer; never put Y.js types in React state |
| Auth.js v5 + Next.js middleware | Import Prisma adapter in middleware.ts | Split config: middleware imports from `auth.config.ts` only (no adapter, no DB) |
| Hocuspocus SQLite + concurrent clients | Write new Y.Doc in fetch() callback | Return raw stored `Uint8Array` as-is, no transformation |

---

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| awareness.getStates() in React render path | Full editor re-render on every remote cursor move | Subscribe via ref + forceUpdate; derive display data at render time from the ref | With 2+ concurrent users |
| Y.js observer calling setState on every event | 60fps re-renders of file tree sidebar during active remote editing | Use ref + forceUpdate, not useState, for Y.js-driven UI | Immediately with 2+ users |
| Monaco language workers loading synchronously | First autocomplete/syntax highlight request blocks main thread 200ms | Use `@monaco-editor/react`'s `loader.config()` to defer worker load until editor is interactive | First user interaction with editor |
| Multiple HocuspocusProvider instances (Strict Mode leak) | Two simultaneous WebSocket connections; double cursor renders | Always return `provider.destroy()` from useEffect cleanup | In development every render |
| doc.transact() not used for file tree batch operations | Multiple observer events per compound CRUD (e.g., rename = delete + insert) | Wrap all multi-step file tree mutations in a single `doc.transact()` call | During any file rename or move operation |

---

## Security Mistakes

| Mistake | Risk | Prevention |
|---------|------|------------|
| Trusting user-supplied `documentName` in Hocuspocus `onAuthenticate` without database validation | User accesses another user's project document by guessing the name | In `onAuthenticate`, query Postgres to verify the requesting user has read access to the projectId encoded in the document name |
| Passing the full NextAuth session object as Hocuspocus auth token | Session cookie with refresh token exposed to frontend JavaScript | Extract only `userId` and `exp` into a short-lived JWT signed with `AUTH_SECRET` for Hocuspocus auth |
| Using `AUTH_SECRET` in client-side code | Secret exposed in browser bundle | `AUTH_SECRET` must only be used server-side in `onAuthenticate` and the NextAuth route handler |
| No rate limiting on Hocuspocus connections per user | Single user opens 100 tabs, spawning 100 Y.Doc in-memory instances | In `onConnect`, track active connections per userId and reject beyond a threshold |
| Allowing arbitrary `documentName` values | Path traversal or namespace collision between projects | Enforce `projectId:fileId` format and validate both segments exist and the user owns `projectId` |

---

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| No visual indicator when Hocuspocus reconnecting | User types for minutes offline thinking collaboration is live | Show a prominent "Reconnecting…" banner when `provider.status !== 'connected'`; disable editor write on disconnect |
| Editor appears ready but Monaco language workers not loaded | First autocomplete/syntax highlight request fails silently | Show a loading state until `editor.onDidChangeModelLanguage` fires and the language worker has responded |
| All remote cursors same color with no name tooltip | Presence bar is confusing; impossible to tell who is who | Inject per-clientId CSS dynamically from awareness `user.color` field; show name tooltip on cursor head hover |
| File tree selection resets on every remote collaborator edit | Constant jarring jumps to top of file list | Use the ref-based observer pattern instead of direct useState; track selected file in a separate local ref |
| No feedback when opening a file that doesn't exist in Y.Map | Editor shows empty content with no error | Validate that `doc.getMap('files').get(fileId)` exists before calling `MonacoBinding`; show "File not found" state |

---

## "Looks Done But Isn't" Checklist

- [ ] **Y.js Awareness Cleanup:** Call `provider.awareness.setLocalState(null)` on `beforeunload` AND on React component unmount — verify by closing the tab and confirming other users' cursors disappear in under 2 seconds (not 30).
- [ ] **Monaco SSR Guard:** Run `next build` and confirm zero `window is not defined` errors. Run `curl localhost:3000 | grep -i monaco` — output should be empty (no Monaco in server-rendered HTML).
- [ ] **Hocuspocus Auth on Reconnect:** Sign in, leave the tab idle for 20 minutes, make an edit — collaboration must still work without a page reload.
- [ ] **SQLite Persistence:** Restart the Hocuspocus server, reconnect — document state must be identical to pre-restart. Confirm `collab.db` exists as a file (not `:memory:`).
- [ ] **NextAuth v5 Secret:** Remove `AUTH_SECRET` from `.env`, restart — must get an explicit error (not silent failure). Restore the secret and confirm sign-in works.
- [ ] **Session Guard Before WebSocket:** Open the editor while logged out — must redirect to sign-in page before any WebSocket connection is attempted (check Network tab: no WS connection to port 3001 for unauthenticated users).
- [ ] **Strict Mode Double Mount:** In dev mode, confirm only ONE WebSocket connection appears in the Network tab per editor mount (validates provider.destroy() cleanup).
- [ ] **Multi-Cursor Colors:** Connect two browsers as two different users — cursors must appear with distinct colors and name tooltips.
- [ ] **File Tree CRUD:** In two browser tabs, rename a file — both tabs must reflect the new name without either tab's selection resetting or the file tree flickering.
- [ ] **Cross-Package Runtime Imports:** Run the full `npm run build` (not just `tsc --noEmit`) and confirm zero `ERR_PACKAGE_PATH_NOT_EXPORTED` errors.

---

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Hocuspocus auth reconnect failure (v2 bug) | LOW | Upgrade to v3+; no data loss — SQLite state is preserved |
| Ghost cursors in production | LOW | Deploy awareness cleanup fix; existing ghosts clear within 30 seconds automatically |
| Monaco SSR crash blocking build | MEDIUM | Add `dynamic(() => import(...), { ssr: false })` wrapper; redeploy — no data loss |
| Y.js sync loop causing 60fps re-renders | MEDIUM | Refactor observer to ref + forceUpdate pattern; no data migration needed |
| SQLite content duplication after server restart | HIGH | Drop and recreate the affected document rows in `collab.db`; prevention is the only clean remedy |
| NextAuth v5 wrong secret (all sessions broken) | LOW | Set `AUTH_SECRET`; all existing sessions invalidated (users re-login once) |
| npm workspace `ERR_PACKAGE_PATH_NOT_EXPORTED` | MEDIUM | Add `exports` entries in `packages/shared/package.json`; rebuild all consumers |
| Orphaned HocuspocusProvider from missing cleanup | LOW | Add `provider.destroy()` to useEffect return; resolves on next page load |

---

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| Hocuspocus auth reconnect failure | Hocuspocus server (Dev 1, Day 1) | 20-minute idle test: edits still sync after reconnect |
| NextAuth v5 env var / cookie / Edge Runtime | Auth setup (Dev 1, early) | Remove AUTH_SECRET: explicit error in logs |
| Monaco SSR crash | Editor component (Dev 1, first commit) | `next build` zero SSR errors |
| React + Y.js sync loop | File tree implementation (Dev 1) | 2-user session: no 60fps re-renders in React DevTools |
| Awareness ghost cursors + styling | Presence implementation (Dev 1) | Cursor disappears <2s after tab close; distinct colors per user |
| SQLite doc not unloaded + fetch() duplication | Hocuspocus persistence (Dev 1) | RSS stable after clients disconnect; no content duplication on restart |
| Session-before-WebSocket race condition | Editor integration (Dev 1) | No WS connection to port 3001 before session authenticated |
| npm workspaces TypeScript resolution | Scaffold validation (Day 1) | Full `npm run build` succeeds in CI |

---

## Sources

- [Hocuspocus issue #566 — v2 will not reauthenticate upon reconnect](https://github.com/ueberdosis/hocuspocus/issues/566)
- [Hocuspocus issue #813 — "authentication token required" false positive error](https://github.com/ueberdosis/hocuspocus/issues/813)
- [Hocuspocus issue #846 — Memory leak in direct connection (doc not unloaded)](https://github.com/ueberdosis/hocuspocus/issues/846)
- [Hocuspocus issue #752 — Periodic reauthentication request](https://github.com/ueberdosis/hocuspocus/issues/752)
- [Hocuspocus issue #755 — Unable to find documentation on refreshing/replacing auth token](https://github.com/ueberdosis/hocuspocus/issues/755)
- [Hocuspocus Authentication Guide](https://tiptap.dev/docs/hocuspocus/guides/authentication)
- [Hocuspocus SQLite Extension Documentation](https://tiptap.dev/docs/hocuspocus/server/extensions/sqlite)
- [y-websocket issue #47 — WSSharedDoc memory leak (Awareness not destroyed)](https://github.com/yjs/y-websocket/issues/47)
- [Yjs Awareness Documentation — 30-second offline timeout](https://docs.yjs.dev/api/about-awareness)
- [y-monaco — Unable to get live cursors with specified colors](https://discuss.yjs.dev/t/unable-to-get-live-cursors-with-specified-colors-and-username-using-y-monaco/2485)
- [y-monaco GitHub — README and awareness setup](https://github.com/yjs/y-monaco)
- [Yjs — React state management and Y.js discussion](https://discuss.yjs.dev/t/react-state-management-and-yjs/351)
- [Yjs Transactions Documentation](https://beta.yjs.dev/docs/api/transactions/)
- [Auth.js v5 Migration Guide](https://authjs.dev/getting-started/migrating-to-v5)
- [Auth.js Edge Compatibility Guide](https://authjs.dev/guides/edge-compatibility)
- [Auth.js JWT Reference](https://authjs.dev/reference/nextjs/jwt)
- [vercel/next.js issue #72613 — Monaco Editor + Turbopack dynamic imports](https://github.com/vercel/next.js/issues/72613)
- [react-monaco-editor issue #271 — Not working with Next.js](https://github.com/react-monaco-editor/react-monaco-editor/issues/271)
- [microsoft/TypeScript issue #54359 — exports field not resolved with workspace symlinks](https://github.com/microsoft/TypeScript/issues/54359)
- [React Strict Mode — double mount effects](https://react.dev/reference/react/StrictMode)
- [NextAuth.js — session cookie name change (v4 → v5)](https://authjs.dev/getting-started/migrating-to-v5)

---
*Pitfalls research for: iTECify v1.1 — Collaborative Editor Core (Hocuspocus + Monaco + Y.js + NextAuth v5)*
*Researched: 2026-03-28*
