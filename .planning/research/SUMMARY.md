# Project Research Summary

**Project:** iTECify — Real-time collaborative AI-powered coding sandbox
**Domain:** Collaborative editor core — Hocuspocus + Monaco + Auth.js v5 + Y.js (milestone v1.1)
**Researched:** 2026-03-28
**Confidence:** HIGH

## Executive Summary

iTECify v1.1 (Collaborative Editor Core) integrates four well-documented but highly coupling-sensitive technologies: Hocuspocus (Y.js WebSocket server), Monaco Editor, Auth.js v5, and Y.js CRDT. The combination is production-proven — Replit migrated to the same Y.js CRDT approach in 2023 — but the integration seams are where all bugs originate. The core thesis is simple: Y.js handles all conflict resolution automatically; the developer's job is to wire it correctly and avoid the anti-patterns that cause silent failures. Competitor editors (CodeSandbox, Replit) use proprietary OT or Y.js backends; iTECify uses Hocuspocus which provides authentication hooks, extension-based persistence, and a direct-connection API for the future AI peer — features that generic `y-websocket-server` lacks.

The recommended approach is to build in strict dependency order: Auth.js v5 foundation first, then the WS token bridge (auth handshake between Next.js and Hocuspocus), then the full Hocuspocus server, then the Monaco/Y.js editor client, then file tree and presence bar. Dashboard and login can run in parallel after Auth.js is established. This order is non-negotiable — every downstream component depends on a verified session and a connected, authenticated WebSocket provider. The entire milestone targets Dev 1 (one developer) over a single sprint, with its outputs directly unblocking Dev 2 (terminal) and Dev 3 (AI peer) who need the structural layout slots and a stable Y.Doc respectively.

The key risk is silent failure: three of the eight documented pitfalls produce no visible error (wrong env var name for Auth.js v5, JWE/JWS token mismatch in Hocuspocus auth, Monaco SSR crash that passes `tsc` but fails at runtime). The mitigation is to establish each integration layer with its verification test before building on top of it. The WS token bridge (`/api/auth/ws-token`) is the single most non-obvious architectural element — it bridges Auth.js's encrypted JWE session cookies (which Hocuspocus cannot decode) to a plain HS256 JWT that Hocuspocus can verify. Building without it causes an `onAuthenticate` hook that always throws, with an error message that looks like a wrong secret rather than a format mismatch.

---

## Key Findings

### Recommended Stack

The existing monorepo baseline (Next.js 16, React 19, Prisma, PostgreSQL, TypeScript 6 strict) is already installed and validated from Phase 01. This milestone adds twelve new packages. The most critical version constraint is the Y.js singleton: `yjs` must be pinned to a single version across all workspaces via a root `overrides` entry. If two different versions coexist in `node_modules`, CRDT merges silently diverge — cursors stop syncing, documents diverge, with no error message.

Auth.js v5 (`next-auth@beta`) is required for App Router compatibility; v4 is incompatible with the RSC model. `@hocuspocus/server` v4.0.0-rc.0 must be avoided — it requires `@y/y`, the unreleased rebranded yjs package, which breaks the entire stable ecosystem (`y-monaco`, `y-websocket`, `@hocuspocus/provider`). Monaco cannot run under Turbopack (open issue vercel/next.js#72613); webpack mode is mandatory. Note: the Phase 01 baseline uses Next.js 16, React 19, and Tailwind v4 — the global SUMMARY.md version matrix from earlier research (which referenced Next.js 15, React 18, Tailwind v3) is superseded by the actual installed versions confirmed by STACK.md on 2026-03-28.

**Core technologies:**
- `@hocuspocus/server@^3.4.4`: Y.js WebSocket collaboration server on port 3001 — built-in auth hooks, extension system, persistence; 3.x is the latest stable line (3.4.4 verified)
- `@hocuspocus/extension-sqlite@^3.4.4`: persist Y.Doc binary state — zero extra infrastructure; must use a file path, never `:memory:`; WAL mode required to prevent write lock contention
- `yjs@^13.6.30`: CRDT shared types (Y.Doc, Y.Map, Y.Array, Y.Text) — must be a singleton enforced via root `overrides`; 13.6.30 satisfies all three peer dep ranges
- `y-monaco@^0.1.6`: bind Y.Text to Monaco `ITextModel` — handles undo/redo and cursor awareness correctly; manual binding is error-prone
- `@monaco-editor/react@^4.7.0`: Monaco React wrapper with SSR-safe lazy loading — v4.7.0 is the first stable version with React 19 peer dep support
- `@hocuspocus/provider@^3.4.4`: Y.js WebSocket client — speaks Hocuspocus auth handshake; handles reconnection with exponential backoff; exposes `awareness`
- `next-auth@beta` (v5.0.0-beta.30): Auth.js v5 — required for App Router; `AUTH_*` env prefix replaces `NEXTAUTH_*`; `await auth()` replaces `getServerSession()`
- `@auth/prisma-adapter@^2.11.1`: persist sessions and OAuth accounts to Prisma — v5 replacement for deprecated `@next-auth/prisma-adapter`
- `jose`: mint short-lived HS256 JWTs for the WS token bridge (Auth.js → Hocuspocus)
- `@xterm/xterm@^6.0.0`: terminal emulator placeholder — install now so Dev 2 does not need a dependency bump PR; the unscoped `xterm` is deprecated

### Expected Features

All features in this milestone are P1. There are no optional items — every feature on the list is a prerequisite for the collaborative editor to function or for unblocking Dev 2 (terminal) or Dev 3 (AI peer).

**Must have (table stakes):**
- Real-time text sync with no merge conflicts — Y.js CRDT handles automatically; wiring must be correct (provider → Y.Doc → MonacoBinding initialization order is strict)
- Remote cursor and selection display — y-monaco renders when awareness is passed to MonacoBinding; per-clientId CSS injection required for distinct user colors
- Presence bar showing connected user avatars — awareness state `{ user: { name, color } }` per clientId; subscribe via `awareness.on("update")`
- User-specific cursor color and label — deterministic hash of user ID, not `Math.random()`; survives reconnect and session changes
- Session-scoped authentication — Hocuspocus `onAuthenticate` validates JWT; throws to reject unauthenticated connections
- Document persistence that survives server restart — `@hocuspocus/extension-sqlite` with file-based database path; WAL mode enabled
- File tree navigation — `Y.Array<FileNode>` on `YDOC_KEYS.FILE_TREE`; all peers see file operations as CRDT events (not local state)
- Multi-file open with tabs — local React state for open tabs; MonacoBinding swapped on tab switch with mandatory `binding.destroy()` before remount
- File CRUD (create, rename, delete) — all multi-step operations wrapped in `ydoc.transact()` for atomic delivery to all peers
- Protected editor routes — Next.js middleware using `auth()` from Auth.js v5; guards `/dashboard` and `/editor/:id`
- Dashboard with project list and creation — Prisma query on `Project` model; project ID becomes the Hocuspocus room name
- GitHub OAuth login — Auth.js v5 GitHub provider; `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`, `AUTH_SECRET` in `.env`

**Should have (differentiators within v1.1):**
- AI-ready Y.Doc structure initialized on room creation — `files`, `fileTree`, `ai-suggestions`, `metadata` seeded in `onLoadDocument` so Dev 3 can write to `ai-suggestions` without a schema migration
- Awareness color assignment that survives reconnect — deterministic HSL from user ID hash in `packages/shared`; same user always gets the same color across sessions
- File tree as authoritative shared state — `Y.Array` in Y.Doc, not local React state; all peers see file operations in real time as CRDT events
- JWT token bridge from Auth.js to Hocuspocus — no separate auth microservice; `AUTH_SECRET` is the only shared secret between the two processes
- Placeholder panels for terminal and AI — structural layout slots that unblock Dev 2 and Dev 3 immediately

**Defer (v2+):**
- LSP / IntelliSense for non-TS/JS languages — requires per-language backend server and port multiplexing; Monaco built-in TS worker covers primary use case in v1
- Y.js version snapshots and history — complex storage format and diff viewer UX; Y.js built-in undo manager per Y.Text covers immediate need
- Git integration
- One-click deployment

### Architecture Approach

The architecture follows the existing two-port constraint (port 3001 = Hocuspocus only, port 3002 = Express + Socket.io, never mixed) and monorepo workspace structure established in Phase 01. The new integration adds one non-obvious bridging layer: Auth.js v5 encrypts sessions as JWE (not readable JWTs), which Hocuspocus cannot decode with `jose.jwtVerify()`. A dedicated Next.js Route Handler (`/api/auth/ws-token`) reads the session via `auth()` server-side and mints a short-lived HS256 JWT using `jose`. This is the only coupling point between the two processes — both share only `AUTH_SECRET`. The full data flow is: GitHub OAuth → Auth.js session cookie → `/api/auth/ws-token` → HS256 JWT → HocuspocusProvider → Hocuspocus `onAuthenticate` → verified user context.

**Major components:**
1. `apps/web/auth.ts` + `apps/web/auth.config.ts` — Auth.js v5 root config with GitHub OAuth and Prisma adapter; split into two files to satisfy the Edge Runtime constraint (middleware cannot import Prisma)
2. `apps/web/src/middleware.ts` — route guard using `auth.config.ts` only; redirects unauthenticated users from `/dashboard` and `/editor/*` to `/login`
3. `apps/web/src/app/api/auth/ws-token/route.ts` — WS token bridge; mints short-lived HS256 JWT from verified Auth.js session for Hocuspocus consumption
4. `apps/server/src/hocuspocus.ts` — full Hocuspocus Server replacing Phase 01 stub; JWT `onAuthenticate`, SQLite persistence with WAL mode, Y.Doc seeding via `YDOC_KEYS`
5. `apps/web/src/components/editor/CollaborativeEditor.tsx` — HocuspocusProvider lifecycle, Y.Doc creation, awareness initialization; gates on `status === 'authenticated'`; returns `provider.destroy()` from `useEffect` cleanup
6. `apps/web/src/components/editor/MonacoPane.tsx` — Monaco loaded via `dynamic(..., { ssr: false })`; `MonacoBinding` per active file from `Y.Map<Y.Text>`; `binding.destroy()` + `model.dispose()` on file switch
7. `apps/web/src/components/file-tree/FileTree.tsx` — `Y.Array<FileNode>` CRUD wrapped in `ydoc.transact()`; ref + forceUpdate observer pattern (not useState); transaction origin tags to filter own writes
8. `apps/web/src/components/editor/PresenceBar.tsx` — `awareness.on("update")` subscription; per-clientId dynamic CSS injection for cursor colors; `setLocalState(null)` on unmount and `beforeunload`

**Build order (strict dependency chain):**
Auth.js v5 → WS token bridge → Hocuspocus server → CollaborativeEditor scaffold → MonacoPane + binding → FileTree → PresenceBar → Dashboard + login (parallel from Auth.js step)

### Critical Pitfalls

1. **Hocuspocus auth fails silently on reconnect** — pass `token` as an async function (re-fetched per reconnect), not a static string; this is a confirmed bug in Hocuspocus v2 fixed in v3; add explicit `onClose` handler for code 4401; address in Phase 3 (Hocuspocus server)

2. **Auth.js v5 JWE/JWS mismatch — `onAuthenticate` always throws** — Auth.js v5 encrypts sessions as JWE; `jose.jwtVerify()` expects JWS and always fails; use the WS token bridge pattern: mint a plain HS256 JWT on the Next.js side that Hocuspocus can verify normally; address in Phase 2 (WS token bridge)

3. **Auth.js v5 wrong env var / Edge Runtime crash** — set `AUTH_SECRET` (not `NEXTAUTH_SECRET`) from day one; use split config (`auth.config.ts` for Edge/middleware, `auth.ts` for route handlers with Prisma adapter); address in Phase 1 (Auth.js)

4. **Monaco SSR crash** — every component importing `@monaco-editor/react`, `y-monaco`, or `@hocuspocus/provider` must be `"use client"` loaded via `dynamic(..., { ssr: false })`; never use `--turbopack`; must be the very first pattern established when the editor component is introduced

5. **React + Y.js sync loop (60fps re-renders of file tree)** — never put Y.js shared types in `useState`; use `useRef` + `forceUpdate` reducer for all Y.js observer subscriptions; filter by `event.transaction.origin` to skip own writes; address in Phase 6 (FileTree)

6. **Y.js awareness ghost cursors + server memory leak** — call `provider.awareness.setLocalState(null)` on both component unmount AND `window.beforeunload`; always return `provider.destroy()` from `useEffect` cleanup; address in Phase 4 (CollaborativeEditor scaffold) and Phase 7 (PresenceBar)

7. **SQLite content duplication on server restart** — in the `fetch()` callback, return the raw stored `Uint8Array` with zero transformation; never reconstruct a Y.Doc to "validate" the binary; retroactive fix requires wiping the database; address in Phase 3

8. **Session-before-WebSocket race condition + Strict Mode double-mount** — gate `HocuspocusProvider` initialization on `status === 'authenticated'`; the Strict Mode double-mount creates orphaned connections and visible duplicate cursors if `provider.destroy()` is omitted from `useEffect` cleanup

---

## Implications for Roadmap

The build order is strictly determined by dependencies. There is no flexibility in sequencing — each phase is a prerequisite for the next. The phase structure below maps directly to the dependency-driven build order from ARCHITECTURE.md, with Dashboard extracted as a parallel track.

### Phase 1: Auth.js v5 Foundation
**Rationale:** Every downstream component requires a verified session. Retrofitting the split-config Edge Runtime pattern after server components and route handlers exist requires touching every file that calls `auth()`. The `Account` model Prisma migration must run before GitHub OAuth works.
**Delivers:** GitHub OAuth sign-in, JWT sessions with `AUTH_SECRET`, split config (`auth.config.ts` / `auth.ts`), route protection middleware, `Account` model Prisma migration, `.env.example` with `AUTH_*` vars
**Addresses:** GitHub OAuth login, protected editor routes (table stakes)
**Avoids:** Auth.js v5 wrong env var / cookie name / Edge Runtime crash (Pitfall 3); Prisma adapter in middleware crash

### Phase 2: WS Token Bridge
**Rationale:** Auth.js v5 encrypts sessions as JWE; Hocuspocus `onAuthenticate` needs a plain verifiable JWT. This is a short phase (one API route + `jose` dependency) but must be completed and tested in isolation before any Hocuspocus work begins — the `onAuthenticate` hook cannot be validated without a token it can actually verify.
**Delivers:** `GET /api/auth/ws-token` route minting short-lived HS256 JWT via `jose`; verified against `onAuthenticate` stub
**Addresses:** JWT token bridge differentiator; eliminates need for a separate auth microservice
**Avoids:** JWE/JWS mismatch in `onAuthenticate` (Pitfall 2); Anti-Pattern 3 (passing Auth.js JWE directly to Hocuspocus)

### Phase 3: Full Hocuspocus Server
**Rationale:** The editor client cannot connect until the server validates tokens, seeds Y.Doc, and persists state. WAL mode and the correct `fetch()` implementation (raw `Uint8Array` pass-through) must be in this phase — retroactively fixing SQLite content duplication requires wiping the database. The Hocuspocus server must be validated in isolation before the frontend is wired.
**Delivers:** Full `@hocuspocus/server@^3.4.4` on port 3001; JWT `onAuthenticate` using `jwtVerify`; SQLite persistence with WAL mode and file path; idempotent Y.Doc seeding via `YDOC_KEYS` in `onLoadDocument`
**Addresses:** Hocuspocus room management, document persistence, Y.Doc structure initialization (table stakes + differentiator)
**Avoids:** Hocuspocus auth reconnect failure (Pitfall 1); SQLite content duplication and memory leak (Pitfall 7); `:memory:` anti-pattern

### Phase 4: CollaborativeEditor Scaffold
**Rationale:** MonacoPane, FileTree, and PresenceBar all depend on a connected `HocuspocusProvider` with a valid `Y.Doc` and `awareness` instance. Provider lifecycle, session guard, and awareness initialization must be centralized in `CollaborativeEditor.tsx` before child components are built. Strict Mode double-mount cleanup must be established here.
**Delivers:** `HocuspocusProvider` wiring gated on `status === 'authenticated'`; Y.Doc initialization; awareness setup with deterministic user colors from ID hash; `provider.destroy()` cleanup on unmount; `setAwarenessField("user", { name, color })` on connect
**Addresses:** Deterministic cursor color assignment that survives reconnect (differentiator)
**Avoids:** Session-before-WebSocket race condition (Pitfall 8); orphaned provider from missing cleanup (Pitfall 8); ghost cursors from missing awareness cleanup (Pitfall 6)

### Phase 5: MonacoPane + File Tabs
**Rationale:** The editor is the core value proposition. MonacoBinding depends on a working Y.Doc and awareness from Phase 4. The `dynamic(..., { ssr: false })` guard must be in the first commit that introduces the editor component — adding it retroactively while debugging SSR issues is disorienting.
**Delivers:** Monaco editor loaded via `dynamic(..., { ssr: false })`; `MonacoBinding` per active file path in `Y.Map<Y.Text>`; `binding.destroy()` + `model.dispose()` on file switch; file tab local React state; `detectLanguage(filePath)` for Monaco model language
**Addresses:** Real-time text sync, remote cursor display, multi-file tabs (table stakes)
**Avoids:** Monaco SSR crash (Pitfall 4); MonacoBinding without cleanup (Architecture anti-pattern 5); Turbopack incompatibility

### Phase 6: FileTree Sidebar
**Rationale:** File CRUD depends on a working Y.Doc from Phase 4. The ref + forceUpdate observer pattern established here generalizes to all Y.js-driven React state, including PresenceBar in Phase 7. Building file tree first creates the pattern foundation.
**Delivers:** FileTree sidebar reading `Y.Array<FileNode>` via `ydoc.transact()` CRUD; ref + forceUpdate observer pattern; `event.transaction.origin` filtering; atomic file create/delete wrapping both `fileTree` Y.Array and `files` Y.Map in a single transaction
**Addresses:** File tree navigation, file CRUD, file tree as authoritative shared state (table stakes + differentiator)
**Avoids:** React + Y.js sync loop causing 60fps re-renders (Pitfall 5); optimistic file tree anti-pattern; partial state from multi-step operations outside `ydoc.transact()`

### Phase 7: PresenceBar + Cursor Styling
**Rationale:** Presence depends on the awareness instance from Phase 4. Per-clientId CSS injection and `setLocalState(null)` cleanup on unmount and `beforeunload` must be in the same PR that introduces awareness rendering — not added as a follow-up.
**Delivers:** PresenceBar with connected user avatars and names; dynamic `<style>` injection for `.yRemoteSelection-${clientId}` and `.yRemoteSelectionHead-${clientId}`; `setLocalState(null)` on unmount and `beforeunload`; `provider.destroy()` cleanup
**Addresses:** Remote cursor display, presence bar, user-specific cursor color and label (table stakes)
**Avoids:** Ghost cursors persisting after tab close (Pitfall 6); all remote cursors same color anti-pattern; server memory leak from awareness not destroyed

### Phase 8: Dashboard + Login (Parallel Track)
**Rationale:** Can start immediately after Phase 1 completes — requires only a verified session and the Prisma `Project` model (already scaffolded in Phase 01). Runs in parallel with Phases 4–7 with no cross-dependency.
**Delivers:** Login page with GitHub OAuth sign-in button; dashboard page with project list (Prisma `Project` query) and create project form; editor layout with structural placeholder panels for Dev 2 (terminal) and Dev 3 (AI); `@xterm/xterm` installed as placeholder
**Addresses:** Dashboard with project management, OAuth login, placeholder panels (table stakes + differentiator)
**Avoids:** Missing entry point to the editor

### Phase Ordering Rationale

- **Auth before everything:** Three pitfalls (Pitfalls 1, 3, 8) are impossible to debug without a working, verified auth pipeline. The split-config Edge Runtime constraint affects `middleware.ts` which is the first file touched — setting it up incorrectly forces a rewrite of every consuming file.
- **Token bridge before Hocuspocus server:** The `onAuthenticate` hook cannot be validated without a token format it can actually decode. Building the server first and deferring the bridge produces false "auth works" conclusions in local testing.
- **CollaborativeEditor scaffold before child components:** `CollaborativeEditor.tsx` is the dependency injection point for the single `Y.Doc` and `HocuspocusProvider` instances shared by MonacoPane, FileTree, and PresenceBar. Building children without it leads to each component creating its own provider, which breaks CRDT convergence.
- **FileTree before PresenceBar:** The ref + forceUpdate observer pattern is established in FileTree and then reused identically in PresenceBar. Building them in this order prevents discovering the wrong `useState` approach only after both are built.
- **Dashboard parallel from Phase 1:** Dashboard has no dependency on Hocuspocus, Monaco, or Y.js — only Auth.js session and Prisma. Running it in parallel allows efficient use of a single developer's time.

### Research Flags

Phases likely needing deeper research during planning:
- **Phase 3 (Hocuspocus Server):** The WAL mode pragma insertion point via `@hocuspocus/extension-sqlite` hooks is community-sourced (MEDIUM confidence) — the correct hook (`onListen` or custom `onStoreDocument`) should be validated against Hocuspocus v3 source or changelog before implementation.
- **Phase 5 (MonacoPane + Tabs):** The `binding.destroy()` + `model.dispose()` lifecycle on rapid tab switching has documented edge cases in the Yjs community forum (MEDIUM confidence) but no official Hocuspocus reference implementation. Treat the first working implementation as a testbed and add a stress test before considering Phase 5 done.

Phases with standard patterns (skip research-phase):
- **Phase 1 (Auth.js v5):** Fully documented in official Auth.js migration guide and Edge compatibility guide (HIGH confidence).
- **Phase 2 (WS Token Bridge):** Code sample provided verbatim in ARCHITECTURE.md, verified against official Auth.js and jose docs (HIGH confidence).
- **Phase 4 (CollaborativeEditor Scaffold):** HocuspocusProvider API is stable and documented; session guard is a standard React `useEffect` pattern (HIGH confidence).
- **Phase 6 (FileTree):** Y.Array CRDT operations and the ref + forceUpdate pattern are documented in official Yjs docs and community (HIGH confidence for the pattern; MEDIUM for transaction origin filtering).
- **Phase 7 (PresenceBar):** Awareness API and CSS injection documented in y-monaco README and PITFALLS.md (HIGH confidence).
- **Phase 8 (Dashboard):** Standard Next.js App Router + Prisma patterns (HIGH confidence).

---

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | All versions verified against live npm registry 2026-03-28; peer dep ranges cross-checked; RC packages identified and excluded; installed baseline confirmed from Phase 01 package.json |
| Features | HIGH | Hocuspocus/Y.js/Monaco from official docs; Auth.js v5 from official migration guide; file tree multi-file patterns from Yjs community forum (MEDIUM for that sub-topic specifically) |
| Architecture | HIGH | All critical integration points verified against official Hocuspocus, Auth.js, and y-monaco docs; all code samples are from authoritative sources; WS token bridge pattern cross-referenced with Auth.js third-party backend guide |
| Pitfalls | HIGH | All 8 pitfalls verified against official GitHub issue trackers with specific issue numbers cited; Auth.js migration guide; React Strict Mode docs; Yjs awareness docs |

**Overall confidence:** HIGH

### Gaps to Address

- **Y.js file tree lookup at scale:** `Y.Array<FileNode>` with O(n) linear lookup is acceptable for < 200 nodes. Migration to `Y.Map<FileNode>` would require a contracts change across all three developer packages. Flag as a known limitation in Phase 6 implementation notes.
- **SQLite WAL mode activation hook:** The `db.pragma('journal_mode = WAL')` insertion point in `@hocuspocus/extension-sqlite` is community-sourced. Validate the correct hook during Phase 3 before committing the persistence layer.
- **MonacoBinding rapid tab-switch edge cases:** Simultaneous `binding.destroy()` and new binding creation during rapid tab switching has no official coverage. Add a two-user, rapid tab-switch stress test as a Phase 5 acceptance criterion.
- **Hocuspocus connection rate limiting per user:** PITFALLS.md security section notes that no rate limiting on Hocuspocus connections allows resource exhaustion (100 open tabs = 100 in-memory Y.Doc instances). Out of scope for v1.1 but should be tracked as a v1.2 security hardening item in the security mistakes table.

---

## Sources

### Primary (HIGH confidence)
- npm registry live queries (2026-03-28) — all package versions and peer dep ranges verified: `@hocuspocus/server@3.4.4`, `y-monaco@0.1.6`, `monaco-editor@0.55.1`, `@monaco-editor/react@4.7.0`, `yjs@13.6.30`, `next-auth@5.0.0-beta.30`, `@auth/prisma-adapter@2.11.1`, `@xterm/xterm@6.0.0`
- [Hocuspocus official docs](https://tiptap.dev/docs/hocuspocus/) — hooks reference, authentication guide, SQLite extension, awareness guide
- [Hocuspocus issues #566, #813, #846](https://github.com/ueberdosis/hocuspocus/issues/) — auth reconnect failure, false-positive error message, memory leak; all fixed in v3
- [Auth.js v5 migration guide](https://authjs.dev/getting-started/migrating-to-v5) — `AUTH_*` prefix, file layout, adapter scope, session access pattern
- [Auth.js Edge compatibility guide](https://authjs.dev/guides/edge-compatibility) — split config pattern for middleware
- [Auth.js third-party backend integration guide](https://authjs.dev/guides/integrating-third-party-backends) — WS token bridge rationale
- [Auth.js Prisma adapter docs](https://authjs.dev/getting-started/adapters/prisma) — `@auth/prisma-adapter`, `Account` model requirement
- [y-monaco GitHub README](https://github.com/yjs/y-monaco) — `MonacoBinding` constructor, awareness CSS classes, cleanup
- [Yjs Awareness docs](https://docs.yjs.dev/api/about-awareness) — 30-second offline timeout behavior
- [Yjs Transactions docs](https://beta.yjs.dev/docs/api/transactions/) — `ydoc.transact()` atomicity guarantee
- [vercel/next.js issue #72613](https://github.com/vercel/next.js/issues/72613) — Monaco + Turbopack incompatibility confirmed
- [y-websocket issue #47](https://github.com/yjs/y-websocket/issues/47) — Awareness not destroyed, server memory leak
- [React Strict Mode docs](https://react.dev/reference/react/StrictMode) — double-mount behavior in development

### Secondary (MEDIUM confidence)
- [Yjs community — y-monaco multiple files](https://discuss.yjs.dev/t/y-monaco-multiple-files/289) — file binding swap pattern and edge cases
- [Yjs community — React state management and Y.js](https://discuss.yjs.dev/t/react-state-management-and-yjs/351) — ref + forceUpdate pattern rationale
- [Yjs community — live cursors with colors via y-monaco](https://discuss.yjs.dev/t/unable-to-get-live-cursors-with-specified-colors-and-username-using-y-monaco/2485) — per-clientId CSS injection pattern
- [codevoweb.com — Next.js 15 + NextAuth v5](https://codevoweb.com/how-to-set-up-next-js-15-with-nextauth-v5/) — cross-referenced; multiple sources agree
- [Hocuspocus SQLite extension docs](https://tiptap.dev/docs/hocuspocus/server/extensions/sqlite) — WAL mode approach (hook not specified in docs)

### Tertiary (LOW confidence)
- Monaco SSR pattern (dev.to article) — older but confirmed by multiple current sources that `dynamic + ssr:false` is the correct approach
- [microsoft/TypeScript issue #54359](https://github.com/microsoft/TypeScript/issues/54359) — `exports` field resolution gap with workspace symlinks (documents the risk; fix is in configuration)

---
*Research completed: 2026-03-28*
*Ready for roadmap: yes*
