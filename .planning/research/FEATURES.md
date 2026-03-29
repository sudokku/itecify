# Feature Research

**Domain:** Real-time collaborative AI-powered coding sandbox
**Milestone scope:** v1.1 — Collaborative Editor Core (Dev 1)
**Researched:** 2026-03-28
**Confidence:** HIGH for Hocuspocus/Y.js/Monaco (official docs verified); HIGH for NextAuth.js v5 (official migration guide verified); MEDIUM for file tree Y.js patterns (community-sourced, no single canonical example)

---

## Milestone Focus

This revision focuses exclusively on the five feature areas being built in v1.1:

1. Hocuspocus room management + JWT auth
2. Monaco + Y.js binding (y-monaco)
3. Multi-cursor awareness (Y.js awareness protocol)
4. File tree CRUD via Y.js (Y.Array + Y.Map)
5. NextAuth.js v5 authentication

Prior research covering the full project (competitor analysis, terminal, AI peer, deployment anti-features) remains valid but is not repeated here. This file adds the implementation-level breakdown for the collaborative editor milestone.

---

## Feature Landscape

### Table Stakes (Users Expect These)

Features users assume exist in any collaborative editor. Missing these = product feels incomplete or broken.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Real-time text sync with no merge conflicts | Core promise of a collaborative editor. Users expect Google Docs behavior — edits from any user appear within milliseconds and never produce a conflict | HIGH | y-monaco + HocuspocusProvider wires Y.Text to Monaco model. CRDT handles merges automatically. Setup is mechanical but requires correct initialization order (Y.Doc → Provider → MonacoBinding). |
| Remote cursor / selection display | Every collaborative editor (Google Docs, Figma, CodeSandbox, Replit) shows where other users are editing. Missing = users cannot orient themselves | MEDIUM | y-monaco renders remote cursors when awareness is passed to MonacoBinding. Requires CSS for `.yRemoteSelection` and `.yRemoteSelectionHead` classes plus per-user color injection via `awareness.on("update")` listener. |
| Presence bar (connected user avatars) | Users need to know who else is in the session. A "ghost room" experience (no presence) feels broken | LOW | Y.js awareness tracks `{ user: { name, color } }` per clientId. A React component observing `awareness.getStates()` is sufficient. Colors must be assigned deterministically per user (hash of user ID) to survive reconnect. |
| User-specific cursor color and label | Cursors must be distinguishable. Unlabeled cursors of the same color are indistinguishable and fail the presence contract | LOW | CSS class injection: `yRemoteSelection-${clientId}` with per-user color. Name tooltip on cursor head. Both come from awareness state set by the client on connect. |
| Session-scoped authentication | Hocuspocus rooms must reject unauthenticated connections. Opening a room to anonymous clients is a security hole and breaks any permission model | MEDIUM | `onAuthenticate` hook on the Hocuspocus server validates the JWT. Client passes token via `HocuspocusProvider({ token: jwtString })`. Server throws to reject; returns context object to allow. JWT signed with AUTH_SECRET from NextAuth.js — both systems share the same secret. |
| Document persistence (survives server restart) | Without persistence, every server restart destroys in-progress work. Unacceptable even in development | LOW | Hocuspocus SQLite extension (`@hocuspocus/extension-sqlite`) with `database: "db.sqlite"`. Plug-and-play; no custom hooks needed for v1. `onStoreDocument` is debounced automatically. |
| File tree navigation | Developers need to navigate multi-file projects. A blank editor with no file context is disorienting | MEDIUM | Y.Array on `ydoc.getArray("fileTree")` with `FileNode` objects (from `@itecify/shared`). Reads/writes via Y.js transactions. React component observes `fileTree.observe()`. Tree is authoritative — file creation/deletion modifies `fileTree` AND `files` Y.Map atomically. |
| Multi-file open (tabs) | Switching between open files without losing position is expected in any editor | MEDIUM | Tabs are local React state (which files are "open" and which is "active"). The active file maps to a Monaco model backed by a Y.Text from `ydoc.getMap("files").get(path)`. Switching tabs swaps which Y.Text MonacoBinding is attached to — requires `binding.destroy()` before remounting. |
| File CRUD (create, rename, delete) | A file tree without create/rename/delete is read-only and useless. Users expect full control | MEDIUM | All operations go through Y.js transactions: create = push to `fileTree` YArray + set empty Y.Text in `files` YMap; rename = update node in `fileTree` + reassign key in `files`; delete = remove from both. Transactions ensure atomicity across all peers. |
| Protected editor routes | Unauthenticated users must not access project editor pages. Redirect to login is standard | LOW | Next.js middleware using `auth()` from Auth.js v5. Matcher targets `/dashboard/:path*` and `/editor/:path*`. One middleware file handles all protected routes. |
| Dashboard with project list and creation | Users need a way to create projects and navigate between them. Without this, the editor has no entry point | MEDIUM | Standard Next.js App Router page. Reads from PostgreSQL via Prisma (`Project` model). Project creation inserts DB row and navigates to `/editor/[projectId]`. The Hocuspocus room name equals the project ID. |
| OAuth login (GitHub) | Developers expect GitHub OAuth as a first-class login method. Username/password forms are friction for developer tools | LOW | Auth.js v5 GitHub provider. Set `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`, `AUTH_SECRET` in `.env`. Auto-detected by Auth.js without explicit config. JWT strategy is the default when no adapter requires database sessions. |

### Differentiators (Competitive Advantage)

Features within v1.1 scope that distinguish this milestone from a basic Monaco integration.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| AI-ready Y.Doc structure initialized on room creation | The Y.Doc is pre-partitioned into `files`, `fileTree`, `ai-suggestions`, and `metadata` maps/arrays from the first connection. This means the AI peer (Dev 3) can write to `ai-suggestions` without any migration or schema change | LOW | `onLoadDocument` hook checks if the doc is new and calls an `initializeYDoc(doc)` helper that primes all four keys. This initialization pattern is not standard in basic Hocuspocus examples and prevents schema drift between devs. |
| Awareness-driven color assignment that survives reconnect | Most examples assign cursor colors randomly on connect, so every reconnect changes a user's color. This creates confusion in longer sessions | LOW | Color is derived from a deterministic hash of the authenticated user's ID (from JWT context in Hocuspocus, passed as awareness `user.color`). Same user always gets the same color across sessions and reconnects. |
| File tree as authoritative shared state (not local-only) | In most multi-file Monaco examples, the file list is local React state. Making it a Y.Array means all users see the same file tree and file creation/deletion is a collaborative event visible to all peers immediately | MEDIUM | Requires treating `fileTree` writes as Y.js transactions, not local state mutations. File creates/deletes that touch both `files` and `fileTree` must be wrapped in `ydoc.transact()` to appear atomic. |
| JWT token issued by Auth.js passed directly to Hocuspocus | The auth pipeline is end-to-end: GitHub OAuth → Auth.js JWT (encrypted JWE) → decoded sub/name/email → passed as `token` to HocuspocusProvider → validated in `onAuthenticate` → user context attached to connection. No separate token service needed | MEDIUM | Requires extracting the raw JWT string on the client (via `getToken({ raw: true })` from `next-auth/jwt`) and passing it to HocuspocusProvider. Server decodes with same `AUTH_SECRET`. Avoids a separate auth microservice. |
| Placeholder panels for terminal and AI (structural) | Editor layout pre-allocates panel slots for Dev 2 (terminal) and Dev 3 (AI). This lets all three devs test integration points in isolation without UI coupling | LOW | Three-panel layout: left sidebar (file tree), center (Monaco), right placeholder panels. Panel components accept children; the AI and terminal panels render `<slot />` or a "coming soon" state. Structural contract defined in v1.1. |

### Anti-Features (Commonly Requested, Often Problematic)

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Socket.io on port 3001 | Seems like a natural WebSocket addition alongside Hocuspocus | Hocuspocus uses the Y.js binary WebSocket protocol. Socket.io's protocol is incompatible. Mixing them on the same port silently corrupts collaboration state | Keep port 3001 exclusively Hocuspocus. All non-CRDT events go to port 3002 (Express + Socket.io). The two-port split is already a locked architectural decision. |
| Language Server Protocol (LSP) in v1.1 | Developers want TypeScript go-to-definition and full IntelliSense | LSP requires a per-language backend server, a WebSocket proxy, and complex lifecycle management. Adds a third service or port multiplexing that conflicts with the two-port architecture | Monaco's built-in TypeScript worker covers the primary use case for TS/JS without any backend. Defer LSP to v2 when the core collaboration loop is stable. |
| Operational Transform instead of CRDT | OT is the alternative to CRDT (used by Google Docs internally) | Y.js CRDT is already the locked technology choice. Switching would eliminate Hocuspocus, y-monaco, and all integration contracts. There is no benefit to exploring this in v1.1 | Use Y.js CRDT as decided. CRDT requires no central transform server — simpler operational model for the two-port architecture. |
| Random session colors (no determinism) | Simple to implement — Math.random() on connect | Every reconnect changes the user's cursor color. In a long session with several disconnects, users cannot tell which cursor is which collaborator. Trust is eroded. | Hash the authenticated user's ID to a fixed HSL color. One utility function in `packages/shared/` shared by client and Hocuspocus context. |
| Monaco keybinding overrides (Cmd+S = server save) | Developers expect Cmd+S to save | Hocuspocus persistence is automatic (debounced `onStoreDocument`). Adding Cmd+S handling creates a false sense that saves are manual and trains users to think the doc is unsaved between keystrokes. Adds complexity with no benefit. | Remove the override. Show a "saved" indicator driven by the Hocuspocus `synced` event instead. |
| CRDT snapshots / version history in v1.1 | Users want undo history or version snapshots | Y.js supports snapshots, but the storage format and UX for presenting history is complex. `@hocuspocus/extension-sqlite` stores a single current document state by default — adding snapshot storage requires schema changes and a diff viewer UI | Y.js built-in undo manager per Y.Text (client-side undo/redo) covers the immediate need. Full version history is a v2+ feature. |
| Optimistic file tree (local state first, Y.js second) | Faster perceived performance on file operations | File tree operations that update local state before Y.js transactions lead to flicker and divergence when the Y.js observer fires and produces the same update. Users see each operation twice. | Drive the file tree component directly from `fileTree.observe()` only. Y.js local updates are synchronous — there is no perceptible latency on local operations. |

---

## Feature Dependencies

```
[GitHub OAuth Login]
    └──requires──> [AUTH_GITHUB_ID, AUTH_GITHUB_SECRET in .env]
    └──produces──> [Auth.js JWT (JWE, encrypted)]

[Protected Editor Routes]
    └──requires──> [GitHub OAuth Login]
    └──implemented via──> [Next.js middleware + auth() from Auth.js v5]

[Dashboard / Project Management]
    └──requires──> [GitHub OAuth Login]
    └──requires──> [PostgreSQL + Prisma Project model]  ← already scaffolded in Phase 01

[Hocuspocus Room (port 3001)]
    └──requires──> [JWT from Auth.js]  (token passed from client)
    └──implements──> [onAuthenticate hook validates JWT with AUTH_SECRET]
    └──implements──> [SQLite persistence via @hocuspocus/extension-sqlite]
    └──initializes──> [Y.Doc structure: files, fileTree, ai-suggestions, metadata]  ← from @itecify/shared YDOC_KEYS

[Monaco Editor + Y.js Co-editing]
    └──requires──> [Hocuspocus Room]  (provider WebSocket connection)
    └──requires──> [Y.Text from ydoc.getMap("files").get(activeFilePath)]
    └──implements──> [MonacoBinding(yText, model, editors, awareness)]

[Multi-cursor Awareness]
    └──requires──> [Monaco Editor + Y.js Co-editing]  (awareness from HocuspocusProvider)
    └──requires──> [User context in awareness state]  (set on connect from JWT)
    └──requires──> [CSS injection for per-user cursor colors]

[Presence Bar (avatars)]
    └──requires──> [Multi-cursor Awareness]  (reads awareness.getStates())

[File Tree CRUD]
    └──requires──> [Hocuspocus Room]  (shared Y.Doc)
    └──requires──> [Y.Array("fileTree") + Y.Map("files")]  ← from YDOC_KEYS schema
    └──uses──> [ydoc.transact() for atomic multi-key operations]

[File Tabs]
    └──requires──> [File Tree CRUD]  (knows which files exist)
    └──requires──> [Monaco Editor]  (swap binding on tab switch)
    └──implements──> [binding.destroy() before remounting MonacoBinding]

[AI-ready Y.Doc structure]
    └──requires──> [Hocuspocus Room]
    └──enables──> [Dev 3 AI peer]  (writes to ai-suggestions without schema changes)

[Placeholder Terminal + AI Panels]
    └──requires──> [Editor Layout]
    └──enables──> [Dev 2 terminal integration]  (structural slot)
    └──enables──> [Dev 3 AI panel integration]  (structural slot)
```

### Dependency Notes

- **JWT shared secret is the single coupling point between Auth.js and Hocuspocus.** Both must use the same `AUTH_SECRET`. This is the only shared configuration between the Next.js frontend and the Hocuspocus server processes.
- **MonacoBinding must be destroyed before switching files.** Calling `binding.destroy()` releases Y.js observers and Monaco model listeners. Failing to do this leaks event listeners and causes ghost cursor behavior from the previous file.
- **File tree Y.Array and files Y.Map must be updated atomically.** A create/delete that updates only one of the two will leave the doc in an inconsistent state visible to all peers. Use `ydoc.transact()` for all file operations.
- **Awareness state must be set before the first edit.** If `awareness.setLocalState({ user: { name, color } })` is called after MonacoBinding, the first edit appears as an anonymous cursor. Set awareness immediately after HocuspocusProvider connects (`provider.on("connect", () => awareness.setLocalState(...))`).
- **Y.Doc initialization (onLoadDocument) must be idempotent.** If the doc already has keys (loaded from SQLite), the initialization helper must not overwrite them. Check `!ydoc.getMap("files").size` or similar before calling `set()`.

---

## MVP Definition for v1.1

### Build in This Milestone (v1.1 — Dev 1 Scope)

Minimum set needed to validate the collaborative editor core and unblock Dev 2 + Dev 3.

- [ ] Hocuspocus server on port 3001 with SQLite persistence + JWT `onAuthenticate` hook
- [ ] Y.Doc initialized with `files`, `fileTree`, `ai-suggestions`, `metadata` keys on first load
- [ ] Monaco Editor wired to Y.Text via MonacoBinding with awareness passed
- [ ] Remote cursors visible with per-user colors derived from user ID hash
- [ ] Presence bar showing connected user avatars and names
- [ ] File tree sidebar reading `fileTree` Y.Array with create, rename, delete operations
- [ ] File tabs tracking open files in local React state, switching MonacoBinding on tab change
- [ ] Auth.js v5 GitHub OAuth with JWT strategy; `AUTH_SECRET` shared with Hocuspocus
- [ ] Protected routes via Next.js middleware (`/dashboard`, `/editor/:projectId`)
- [ ] Dashboard page with project list (Prisma query) and create project form
- [ ] Editor layout with structural placeholder panels for terminal and AI

### Defer to Dev 2 / Dev 3 / v1.x

- [ ] Express + Socket.io event server (port 3002) — Dev 2 scope
- [ ] xterm.js terminal connected to Docker exec — Dev 2 scope
- [ ] AI peer writing to `ai-suggestions` Y.Map — Dev 3 scope
- [ ] AI suggestions panel with accept/dismiss UI — Dev 3 scope
- [ ] Multi-language Docker execution — Dev 2 scope

### Defer to v2+

- [ ] LSP / IntelliSense for non-TS/JS languages
- [ ] Version history / Y.js snapshots
- [ ] Git integration
- [ ] One-click deployment

---

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Hocuspocus room + JWT auth + SQLite | HIGH | MEDIUM | P1 |
| Y.Doc structure initialization | HIGH | LOW | P1 |
| Monaco + y-monaco binding | HIGH | MEDIUM | P1 |
| Remote cursors (awareness + CSS) | HIGH | LOW | P1 |
| Presence bar (avatar list) | HIGH | LOW | P1 |
| Auth.js v5 GitHub OAuth + JWT | HIGH | LOW | P1 |
| Protected routes (middleware) | HIGH | LOW | P1 |
| File tree sidebar (Y.Array read + observe) | HIGH | MEDIUM | P1 |
| File CRUD (create / rename / delete) | HIGH | MEDIUM | P1 |
| File tabs (local state + binding swap) | HIGH | MEDIUM | P1 |
| Dashboard + project management | MEDIUM | MEDIUM | P1 |
| Placeholder terminal + AI panels | HIGH (unblocks Dev 2/3) | LOW | P1 |
| Deterministic cursor color from user ID | MEDIUM | LOW | P1 |
| LSP / IntelliSense (non-TS/JS) | MEDIUM | HIGH | P3 |
| Y.js version snapshots | MEDIUM | HIGH | P3 |

**Priority key:**
- P1: Must have for v1.1 launch
- P2: Should have, add when possible
- P3: Nice to have, future consideration

---

## Competitor Feature Analysis

(Scoped to collaborative editor experience only — not full platform comparison)

| Feature | CodeSandbox | Replit | iTECify v1.1 Approach |
|---------|-------------|--------|------------------------|
| Collaboration protocol | Proprietary OT-based sync | Y.js CRDT (added 2023) | Y.js CRDT via Hocuspocus — same CRDT model as Replit's backend |
| Remote cursors | Yes, avatar follow mode | Yes, live colored cursors per user | Y.js awareness + y-monaco CSS injection — same outcome, no third-party service |
| File tree as shared state | Local per-session, server-authoritative | Collaborative (Y.js) | Y.Array in Y.Doc — all peers see file ops as CRDT events |
| Auth for collaboration rooms | Project URL = implicit auth | OAuth + team membership | JWT from Auth.js validated in Hocuspocus `onAuthenticate` hook |
| Persistence | Cloud-backed (proprietary) | Cloud-backed (proprietary) | SQLite via `@hocuspocus/extension-sqlite` (dev); swappable for Database extension in prod |
| Editor | CodeMirror 6 | CodeMirror 6 | Monaco (VS Code engine) — stronger TS/JS built-in support |

---

## Sources

- [Hocuspocus — Hooks reference](https://tiptap.dev/docs/hocuspocus/server/hooks) — official docs, verified 2026-03-28
- [Hocuspocus — Authentication guide](https://tiptap.dev/docs/hocuspocus/guides/auth) — official docs, verified 2026-03-28
- [Hocuspocus — SQLite extension](https://tiptap.dev/docs/hocuspocus/server/extensions/sqlite) — official docs, verified 2026-03-28
- [Hocuspocus — Persistence guide](https://tiptap.dev/docs/hocuspocus/guides/persistence) — official docs, verified 2026-03-28
- [y-monaco — GitHub repository](https://github.com/yjs/y-monaco) — official repo, verified 2026-03-28
- [Monaco + Hocuspocus example](https://tiptap.dev/hocuspocus/examples/monaco) — official Tiptap example, verified 2026-03-28
- [Auth.js — Migrating to v5](https://authjs.dev/getting-started/migrating-to-v5) — official migration guide, verified 2026-03-28
- [Auth.js — Next.js reference](https://authjs.dev/reference/nextjs) — official docs, verified 2026-03-28
- [y-websocket — Yjs Docs](https://docs.yjs.dev/ecosystem/connection-provider/y-websocket) — official Yjs docs
- [y-monaco — multiple files discussion](https://discuss.yjs.dev/t/y-monaco-multiple-files/289) — Yjs community (MEDIUM confidence: community forum, not official docs)
- [Setting up Auth in Next.js 15 with NextAuth.js v5](https://medium.com/front-end-weekly/setting-up-authentication-in-next-js-15-using-nextauth-js-v5-264f54d5471f) — cross-reference article

---
*Feature research for: iTECify v1.1 — Collaborative Editor Core (Hocuspocus + Monaco + Y.js + NextAuth.js v5)*
*Researched: 2026-03-28*
