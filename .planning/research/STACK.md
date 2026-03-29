# Stack Research

**Domain:** Real-time collaborative AI-powered coding sandbox (v1.1 — Collaborative Editor Core)
**Researched:** 2026-03-28
**Confidence:** HIGH (all versions verified against live npm registry)

---

## Scope of This Document

This file covers NEW packages needed for milestone v1.1. It does not re-document the existing monorepo
scaffold (npm workspaces, Next.js 15/16, Prisma, PostgreSQL, docker-compose) which was validated in Phase 01.

**Actual installed baseline (from package.json inspection):**
- `next@16.2.1`, `react@19.2.4`, `react-dom@19.2.4` — already installed
- `tailwindcss@^4`, `@tailwindcss/postcss@^4`, `shadcn@^4.1.1` — already installed
- `typescript@^6.0.2`, `tsx@^4.21.0`, `concurrently@^9.2.1` — already installed
- `@base-ui/react@^1.3.0`, `lucide-react@^1.7.0` — already installed
- `@itecify/shared@*` — workspace package, already wired

---

## Critical Version Compatibility Warning

The Y.js ecosystem manages a single shared `Y.Doc` instance across multiple packages. If `yjs` is
duplicated in `node_modules` (different versions hoisted to different locations), CRDT merges silently
fail — cursors stop syncing, awareness breaks, document state diverges. Enforce a single version
at the monorepo root:

```json
// root package.json — add this
{
  "overrides": {
    "yjs": "^13.6.30"
  }
}
```

**Do NOT use `@hocuspocus/server@4.0.0-rc.0`.** The RC requires `@y/y` — the unreleased rebranded
yjs package — which is incompatible with the entire stable ecosystem (`y-monaco`, `y-websocket`,
`@hocuspocus/provider`). Stick with `3.4.4`.

---

## New Packages Required for v1.1

### Hocuspocus Collaboration Server (`apps/server`)

| Package | Version | Purpose | Why |
|---------|---------|---------|-----|
| `@hocuspocus/server` | `^3.4.4` | Y.js WebSocket collaboration backend on port 3001 | Built-in auth hooks, extension system, persistence — far more capable than bare `y-websocket-server`; 3.x is latest stable line |
| `@hocuspocus/extension-sqlite` | `^3.4.4` | Persist Y.doc binary state to SQLite | Zero extra infrastructure; SQLite stores raw Y.doc `Uint8Array` and reconstructs on reconnect; use `@hocuspocus/extension-database` + Postgres only if deploying to ephemeral filesystems |
| `yjs` | `^13.6.30` | CRDT shared types (Y.Doc, Y.Map, Y.Array, Y.Text) | Peer dep for both `@hocuspocus/server` (`^13.6.8`) and `y-monaco` (`^13.3.1`); 13.6.30 is latest satisfying both ranges |
| `y-protocols` | `^1.0.7` | Y.js binary protocol (awareness, sync) | Peer dep of `@hocuspocus/server`; install explicitly to avoid hoisting conflicts |

### Monaco Editor + Y.js Client (`apps/web`)

| Package | Version | Purpose | Why |
|---------|---------|---------|-----|
| `@monaco-editor/react` | `^4.7.0` | Monaco React wrapper with SSR-safe lazy loading | v4.7.0 is the first stable release with React 19 peer dep support (verified: peer dep includes `^19.0.0`); earlier 4.6.x only supports React 18 |
| `monaco-editor` | `^0.55.1` | Core VS Code editor engine | Peer dep of `@monaco-editor/react` (requires `>= 0.25.0 < 1`); 0.55.1 is the latest stable; includes syntax highlighting for 50+ languages |
| `y-monaco` | `^0.1.6` | Bind Y.Text to Monaco `ITextModel` | `MonacoBinding` class wires CRDT updates to Monaco's model mutations and renders remote cursors via `Awareness`; handles undo/redo manager correctly (custom UndoManager prevents local undo of remote changes) |
| `@hocuspocus/provider` | `^3.4.4` | Y.js WebSocket client for Hocuspocus | Use this instead of bare `y-websocket` when the server is Hocuspocus — it speaks the Hocuspocus auth handshake, handles reconnection with exponential backoff, and exposes `awareness` for presence |
| `yjs` | `^13.6.30` | Same CRDT instance as server | Must match server-side version; enforced by the root `overrides` entry |

### Authentication (`apps/web`)

| Package | Version | Purpose | Why |
|---------|---------|---------|-----|
| `next-auth` | `5.0.0-beta.30` (install as `@beta`) | Auth.js v5 — GitHub OAuth, JWT sessions, middleware | v5 is required for Next.js App Router; v4 requires `getServerSession(authOptions)` in every Server Component, which is incompatible with the new RSC model; v5 uses `await auth()` with zero boilerplate |
| `@auth/prisma-adapter` | `^2.11.1` | Persist sessions and accounts to Prisma/PostgreSQL | v5 changed adapter scope: `@next-auth/prisma-adapter` is deprecated; this is the replacement; supports Prisma 6.x |

### Terminal Placeholder (`apps/web`)

| Package | Version | Purpose | Why |
|---------|---------|---------|-----|
| `@xterm/xterm` | `^6.0.0` | Terminal emulator in browser | The unscoped `xterm` package is deprecated (last update 2023); `@xterm/xterm` is the official scoped successor; v6 is the current major |
| `@xterm/addon-fit` | `^0.10.0` | Resize terminal canvas to container | Required companion; terminal without fit breaks on window resize |

---

## Installation Commands by Workspace

### `apps/server` — Hocuspocus backend

```bash
cd apps/server
npm install @hocuspocus/server@^3.4.4 \
            @hocuspocus/extension-sqlite@^3.4.4 \
            yjs@^13.6.30 \
            y-protocols@^1.0.7
npm install -D @types/node@^25
```

The `tsx` runner is already installed at the root. No additional dev server tooling needed.

### `apps/web` — Monaco + Y.js + Auth

```bash
cd apps/web
# Editor + collaboration
npm install @monaco-editor/react@^4.7.0 \
            monaco-editor@^0.55.1 \
            y-monaco@^0.1.6 \
            @hocuspocus/provider@^3.4.4 \
            yjs@^13.6.30

# Authentication
npm install next-auth@beta \
            @auth/prisma-adapter@^2.11.1

# Terminal placeholder (Dev 2 hooks in later)
npm install @xterm/xterm@^6.0.0 \
            @xterm/addon-fit@^0.10.0
```

### Root `package.json` — enforce yjs singleton

```json
{
  "overrides": {
    "yjs": "^13.6.30"
  }
}
```

After adding the override, run `npm install` from the root to rebuild the lockfile.

---

## Version Compatibility Matrix

| Package | Version | Peer Deps Met By | Notes |
|---------|---------|-----------------|-------|
| `@hocuspocus/server@3.4.4` | stable | `yjs@^13.6.8`, `y-protocols@^1.0.6` | Latest stable; 3.4.4 verified on npm 2026-03-28 |
| `@hocuspocus/extension-sqlite@3.4.4` | stable | same as server | Uses `sqlite3@^5.1.7` internally (native binding); node-gyp required if no prebuilt binary for your platform |
| `@hocuspocus/provider@3.4.4` | stable | `yjs` (peer, no constraint declared) | Must use with Hocuspocus server, not a generic `y-websocket-server` |
| `y-monaco@0.1.6` | stable | `yjs@^13.3.1`, `monaco-editor@>=0.20.0` | Last release was July 2024; stable, no active churn |
| `@monaco-editor/react@4.7.0` | stable | `react@^19.0.0`, `monaco-editor@>=0.25.0 <1` | v4.7.0 is the first stable to include React 19 in peer deps (verified) |
| `monaco-editor@0.55.1` | stable | — | 0.55.1 is within `>=0.25.0 <1` required by `@monaco-editor/react` |
| `next-auth@5.0.0-beta.30` | beta | `next@>=14.0` | Beta tag on npm but production-grade; `beta.30` is latest as of 2026-03-28 |
| `@auth/prisma-adapter@2.11.1` | stable | `@prisma/client@>=2.26.0` | v2.x supports Prisma 6; do NOT use `@next-auth/prisma-adapter` (deprecated v4 package) |
| `@xterm/xterm@6.0.0` | stable | — | Unscoped `xterm` is deprecated; always use scoped `@xterm/xterm` |
| `yjs@13.6.30` | stable | — | Latest satisfying all three range constraints: `^13.6.8` (hocuspocus), `^13.3.1` (y-monaco), `^13.5.6` (y-websocket) |

---

## Configuration Details

### 1. Monaco Editor — SSR Disable Pattern (Next.js 16 App Router)

Monaco cannot run server-side (no DOM). In the App Router every `dynamic()` call must be inside a
`"use client"` boundary. Two-file split is the standard pattern:

```tsx
// apps/web/src/components/editor/EditorLoader.tsx
"use client";
import dynamic from "next/dynamic";

const CollabEditor = dynamic(
  () => import("./CollabEditorInner"),
  { ssr: false, loading: () => <div className="flex-1 bg-zinc-900" /> }
);

export default CollabEditor;
```

```tsx
// apps/web/src/components/editor/CollabEditorInner.tsx
"use client";
import Editor from "@monaco-editor/react";
import { MonacoBinding } from "y-monaco";
import { HocuspocusProvider } from "@hocuspocus/provider";
import * as Y from "yjs";
// ... MonacoBinding wiring here
```

**Turbopack is confirmed broken with Monaco** (tracked: vercel/next.js#72613). Always run
`next dev` without `--turbopack`. Do not add `"dev": "next dev --turbopack"` to the web scripts.

### 2. MonacoBinding + Awareness (Colored Cursors)

`MonacoBinding` constructor signature:

```ts
new MonacoBinding(
  yText: Y.Text,                            // Y.Map<Y.Text>.get(currentFile)
  model: monaco.editor.ITextModel,          // editor.getModel()
  editors: Set<monaco.editor.IStandaloneCodeEditor>,
  awareness: Awareness                       // provider.awareness
)
```

Remote cursor styling is done via injected CSS classes. `y-monaco` creates
`.yRemoteSelection` and `.yRemoteSelectionHead` elements per client. To color
by user, listen to `awareness.on("update", () => {...})` and inject
`<style>` rules targeting `.yRemoteSelection-{clientID}` with the user's color.
The user's color is stored in awareness state: `provider.setAwarenessField("user", { name, color })`.

### 3. Hocuspocus Server Setup with SQLite

```ts
// apps/server/src/hocuspocus.ts
import { Server } from "@hocuspocus/server";
import { SQLite } from "@hocuspocus/extension-sqlite";

const server = Server.configure({
  port: Number(process.env.HOCUSPOCUS_PORT ?? 3001),
  extensions: [
    new SQLite({
      database: "collab.sqlite",  // MUST specify a path — default is :memory: (wiped on restart)
    }),
  ],
  async onAuthenticate({ token }) {
    // Validate JWT from connection query param: ws://localhost:3001?token=JWT
    // Throw to reject the connection
  },
  async onConnect({ documentName, context }) {
    // documentName = project ID (used as the Y.doc name)
  },
});

server.listen();
```

The `@hocuspocus/extension-sqlite` extension uses `sqlite3` internally (not `better-sqlite3`).
`sqlite3` requires a native binding compiled with node-gyp. On Linux (Docker) this is automatic.
On Windows, ensure `windows-build-tools` or VS Build Tools are installed, or the postinstall
script will fail silently and load will error at runtime.

### 4. HocuspocusProvider Client Setup

```ts
// In CollabEditorInner.tsx (client component)
import { HocuspocusProvider } from "@hocuspocus/provider";
import * as Y from "yjs";
import { YDOC_KEYS } from "@itecify/shared";

const doc = new Y.Doc();
const provider = new HocuspocusProvider({
  url: "ws://localhost:3001",
  name: projectId,           // Y.doc name = project ID
  document: doc,
  token: session?.accessToken,   // JWT from NextAuth session
});

// Get the current file's Y.Text
const fileText = doc.getText(`${YDOC_KEYS.FILES}/${currentFilePath}`);
// Or use Y.Map<Y.Text> as defined in yjs-schema.ts
const filesMap = doc.getMap<Y.Text>(YDOC_KEYS.FILES);
```

### 5. NextAuth.js v5 File Layout

v5 consolidates auth into a single root file. v4 patterns (pages/api/auth) do NOT work.

```
apps/web/
├── auth.ts                              # central config — exports { auth, handlers, signIn, signOut }
├── middleware.ts                        # export { auth as middleware } from "@/auth"
└── src/app/
    └── api/
        └── auth/
            └── [...nextauth]/
                └── route.ts             # export { GET, POST } from "@/auth"
```

**Environment variables (add to `.env.local` and `.env.example`):**

```bash
# v5 — AUTH_ prefix replaces NEXTAUTH_ prefix
AUTH_SECRET="generate with: npx auth secret"    # required; encrypts JWT
AUTH_GITHUB_ID="..."                             # GitHub OAuth App Client ID
AUTH_GITHUB_SECRET="..."                         # GitHub OAuth App Client Secret
# AUTH_URL is auto-detected in development; set explicitly in production
```

**Session access in Server Components:**

```ts
import { auth } from "@/auth";             // v5 pattern
const session = await auth();              // no args; reads cookie automatically
```

**Middleware for protected routes:**

```ts
// middleware.ts
export { auth as middleware } from "@/auth";
export const config = {
  matcher: ["/editor/:path*", "/dashboard/:path*"],
};
```

### 6. xterm.js Terminal Placeholder

The terminal panel is a placeholder in v1.1 (Dev 2 wires the real terminal later).
Install the package but render a non-functional shell UI:

```tsx
// apps/web/src/components/terminal/TerminalPanel.tsx
"use client";
// Import @xterm/xterm only inside useEffect — SSR-safe
import { useEffect, useRef } from "react";

export function TerminalPanel() {
  const containerRef = useRef<HTMLDivElement>(null);
  // Terminal instantiation goes here in v1.2 (Dev 2 scope)
  return (
    <div ref={containerRef} className="h-full bg-zinc-950 p-2 font-mono text-sm text-zinc-400">
      Terminal — coming in next milestone
    </div>
  );
}
```

No active `Terminal` instance needed for v1.1. Having `@xterm/xterm` installed prevents
Dev 2 from needing a dependency bump PR.

---

## Alternatives Considered

| Recommended | Alternative | Why Not |
|-------------|-------------|---------|
| `@hocuspocus/provider` | `y-websocket` client | `y-websocket` WebSocketProvider does not speak the Hocuspocus auth handshake; auth tokens are ignored; use `HocuspocusProvider` when server is Hocuspocus |
| `@hocuspocus/extension-sqlite` | `@hocuspocus/extension-database` + pg | Postgres is overkill for Y.doc binary blobs; SQLite is zero-config and sufficient; switch to extension-database only if deploying to ephemeral filesystems |
| `next-auth@beta` (v5) | `next-auth@4.x` | v4 has no first-class App Router support; requires `getServerSession(authOptions)` in every Server Component and `NEXTAUTH_` env prefix; v5 fixes both |
| `@auth/prisma-adapter` | `@next-auth/prisma-adapter` | The v4-era package is unmaintained and incompatible with v5 session model |
| `@xterm/xterm@6` | `xterm` (unscoped) | `xterm` (unscoped) is deprecated since 2023; `@xterm/xterm` is the official successor with active maintenance |
| `@monaco-editor/react@4.7.0` | `react-monaco-editor` | `react-monaco-editor` requires webpack config rewiring which is incompatible with Next.js without ejecting; `@monaco-editor/react` uses AMD loader, no webpack changes needed |

---

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| `@hocuspocus/server@4.0.0-rc.0` | RC; requires `@y/y` (unreleased rebranded yjs); breaks `y-monaco` and `y-websocket` | `@hocuspocus/server@^3.4.4` |
| `y-websocket@4.0.0-rc.2` (`syncstatus` tag) | RC; requires `@y/y` | `y-websocket@^3.0.0` if needed as a standalone client (but prefer `@hocuspocus/provider` for this project) |
| `@next-auth/prisma-adapter` | Deprecated v4 package; not published for v5 | `@auth/prisma-adapter@^2` |
| `next-auth@latest` (without `@beta`) | Resolves to v4.24.13 which is App Router-incompatible | `next-auth@beta` |
| `xterm` (unscoped npm package) | Deprecated; last update 2023; broken with React 18+ | `@xterm/xterm@^6` |
| `next dev --turbopack` | Monaco Editor breaks with Turbopack (open issue vercel/next.js#72613) | `next dev` (webpack mode) |
| `@types/socket.io` | Socket.io v3+ ships its own declarations | Remove if present; do not add |
| `react-monaco-editor` | Requires webpack config injection; incompatible with Next.js without ejecting | `@monaco-editor/react` |
| Duplicate `yjs` versions across workspaces | CRDT merges silently fail; cursors desync; document diverges | Use root `overrides.yjs` to enforce single version |

---

## Sources

- npm registry live queries (2026-03-28) — `@hocuspocus/server@3.4.4`, `y-monaco@0.1.6`, `monaco-editor@0.55.1`, `@monaco-editor/react@4.7.0`, `yjs@13.6.30`, `next-auth@5.0.0-beta.30`, `@auth/prisma-adapter@2.11.1`, `@xterm/xterm@6.0.0` — HIGH confidence
- [@hocuspocus/server peer deps](https://github.com/ueberdosis/hocuspocus) — `yjs@^13.6.8`, `y-protocols@^1.0.6` — HIGH confidence
- [@monaco-editor/react@4.7.0 peer deps](https://www.npmjs.com/package/@monaco-editor/react) — includes `react@^19.0.0` — HIGH confidence (verified via `npm view`)
- [Hocuspocus SQLite docs](https://tiptap.dev/docs/hocuspocus/server/extensions/sqlite) — configuration options, default `:memory:` warning — HIGH confidence
- [authjs.dev — Migrating to v5](https://authjs.dev/getting-started/migrating-to-v5) — `AUTH_*` prefix, file layout, adapter scope change — HIGH confidence
- [authjs.dev — Environment Variables](https://authjs.dev/guides/environment-variables) — `AUTH_GITHUB_ID` auto-detection — HIGH confidence
- [y-monaco README](https://github.com/yjs/y-monaco/blob/master/README.md) — `MonacoBinding` constructor, awareness CSS classes — HIGH confidence
- [Monaco + Turbopack issue](https://github.com/vercel/next.js/issues/72613) — confirmed broken with Turbopack — HIGH confidence
- [WebSearch: next-auth v5 + Next.js 15/16 App Router patterns (2026)](https://codevoweb.com/how-to-set-up-next-js-15-with-nextauth-v5/) — MEDIUM confidence (multiple sources agree)

---
*Stack research for: iTECify v1.1 — Collaborative Editor Core (Hocuspocus + Monaco + NextAuth v5)*
*Researched: 2026-03-28*
