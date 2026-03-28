# Stack Research

**Domain:** Real-time collaborative AI-powered coding sandbox
**Researched:** 2026-03-28
**Confidence:** MEDIUM-HIGH (all versions verified against npm/GitHub; a few RC versions noted)

---

## Critical Version Compatibility Warning

The Y.js ecosystem is in active flux. Two packages (`y-websocket`, `@hocuspocus/server`) have release candidates
that require `@y/y` (the future rebranded yjs package) rather than `yjs@13`. The stable production approach is
to **pin yjs@13.6.x** and use only the stable (non-RC) releases of all Y.js adjacent packages.

---

## Recommended Stack

### Core Technologies

| Technology | Pinned Version | Purpose | Why |
|------------|---------------|---------|-----|
| Next.js | `^15.0.0` | Frontend framework | App Router, RSC, stable as of Oct 2024 |
| TypeScript | `^5.5.0` | Type safety | Required by all packages in this stack |
| React | `^18.3.0` | UI runtime | React 19 has peer-dep conflicts with `@monaco-editor/react` stable; stay on 18 |
| Tailwind CSS | `^3.4.0` | Styling | Tailwind v4 is incompatible with shadcn/ui stable components; use v3 until shadcn ships v4-stable |
| yjs | `^13.6.15` | CRDT shared data types | Required by y-monaco (`^13.3.1`), Hocuspocus (`^13.6.8`), y-websocket stable |
| @hocuspocus/server | `^2.x` (stable) or `3.x` | Collaboration WebSocket backend | Use latest **stable** (not 4.0.0-rc.0); 3.x line is confirmed to work with yjs@13.6.x |
| @hocuspocus/extension-sqlite | same major as server | SQLite Y.doc persistence | Simple file-based persistence; no extra infra |
| y-websocket | `^1.5.x` (stable) | WebSocket client provider for Y.js | v3.0.0 stable removed server-side; v4.0.0-rc.1 requires `@y/y`; use stable 1.5.x on client |
| y-monaco | `^0.1.6` | Monaco ↔ Y.Text binding | Latest stable; peer: `yjs ^13.3.1`, `monaco-editor >=0.20.0` |
| @monaco-editor/react | `^4.6.0` | Monaco React wrapper | v4.7.0-rc.0 for React 19; v4.6.0 for React 18 (our target) |
| monaco-editor | `^0.52.0` | Core editor engine | Peer dep of @monaco-editor/react; match the wrapper's required range |
| next-auth | `beta` (`5.0.0-beta.25+`) | Authentication | v5 is still beta-tagged on npm but production-grade; required for Next.js 15 App Router |
| @auth/prisma-adapter | `^1.x` | Prisma DB adapter for NextAuth | v5 changed adapter scope from `@next-auth/*` to `@auth/*` |
| PostgreSQL | `^16.x` (server) | Relational database | Prisma supports pg 14-16; pg 16 is LTS |
| Prisma | `^6.x` | ORM + migrations | Prisma 7 released Dec 2025 (Rust-free); evaluate 7 if starting fresh; 6.x is stable |
| @prisma/client | same as `prisma` | Generated DB client | Must match prisma CLI version exactly |
| Express | `^4.21.x` | Event server HTTP layer | v5 released but ecosystem tooling still targets v4; avoid v5 until Socket.io tests it |
| socket.io | `^4.8.3` | Real-time event bus | Latest stable Dec 2025; first-class TypeScript, built-in types, no @types/socket.io needed |
| dockerode | `^4.0.x` | Docker API client (Node.js) | Used on event server only; handles container lifecycle |
| @types/dockerode | `^3.3.x` | TypeScript types for dockerode | Latest is 4.0.1; cross-check against dockerode version |
| @anthropic-ai/sdk | `^0.80.0` | Anthropic Claude API client | Latest stable March 2026; streaming included |
| ollama | `^0.6.3` | Ollama local LLM client | Official JS/TS library; mirrors Ollama REST API |

### Frontend Libraries

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| shadcn/ui | `latest` CLI | Component library built on Radix | Always — init via `npx shadcn@latest init`; use Tailwind v3 config |
| @xterm/xterm | `^5.5.0` | Terminal emulator in browser | xterm 5.x uses scoped `@xterm/*` packages; old `xterm` (unscoped) is deprecated |
| @xterm/addon-fit | `^0.10.x` | Resize terminal to container | Companion addon, same major as @xterm/xterm |
| @xterm/addon-web-links | `^0.11.x` | Clickable URLs in terminal | Optional but expected in coding tools |

### Development Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| typescript | `^5.5.0` | Compiler | Set `strict: true`; use `composite: true` for project references |
| ts-node | `^10.9.x` | Dev server transpilation | Or use `tsx` for faster iteration |
| tsx | `^4.x` | ESM TypeScript runner | Faster than ts-node for scripts and dev |
| eslint | `^9.x` | Lint | ESLint 9 uses flat config; update `.eslintrc` → `eslint.config.mjs` |
| prettier | `^3.x` | Formatting | Use with `eslint-config-prettier` |
| concurrently | `^9.x` | Run multiple dev servers | Root `dev` script fans out to all workspaces |

---

## Installation Commands by Workspace

### Root `package.json` (monorepo tooling only)

```bash
npm install -D typescript@^5.5 eslint@^9 prettier@^3 concurrently@^9 tsx@^4
```

### `apps/web` (Next.js frontend)

```bash
# Core framework
npm install next@^15 react@^18.3 react-dom@^18.3

# Auth
npm install next-auth@beta @auth/prisma-adapter

# Editor + collaboration
npm install @monaco-editor/react@^4.6.0 monaco-editor@^0.52 y-monaco@^0.1.6 yjs@^13.6.15 y-websocket@^1.5

# Terminal
npm install @xterm/xterm@^5.5 @xterm/addon-fit @xterm/addon-web-links

# UI
npm install tailwindcss@^3.4 postcss autoprefixer @tailwindcss/typography
npx shadcn@latest init

# Types
npm install -D @types/node @types/react @types/react-dom typescript
```

### `apps/collab-server` (Hocuspocus on port 3001)

```bash
# Hocuspocus — pin stable, NOT 4.0.0-rc.0
npm install @hocuspocus/server@^3 @hocuspocus/extension-sqlite@^3 yjs@^13.6.15
npm install -D typescript tsx @types/node
```

### `apps/event-server` (Express + Socket.io on port 3002)

```bash
npm install express@^4.21 socket.io@^4.8 dockerode@^4 cors
npm install -D typescript tsx @types/node @types/express @types/dockerode@^3.3 @types/cors
```

### `packages/ai-peer`

```bash
npm install @anthropic-ai/sdk@^0.80 ollama@^0.6 yjs@^13.6.15
npm install -D typescript @types/node
```

### `packages/shared`

```bash
npm install yjs@^13.6.15 zod@^3
npm install -D typescript @types/node
```

---

## Version Compatibility Matrix

| Package | Works With | Incompatible With | Notes |
|---------|------------|-------------------|-------|
| `yjs@^13.6.15` | `y-monaco@0.1.6`, `@hocuspocus/server@3.x`, `y-websocket@1.5.x` | `y-websocket@4.0.0-rc` (needs `@y/y`) | Pin at 13.6.x across ALL workspaces |
| `@hocuspocus/server@3.x` | `yjs@^13.6.8` | `4.0.0-rc.0` (RC, untested) | 3.4.4 is the latest stable |
| `@monaco-editor/react@4.6.0` | `react@^18.3`, `monaco-editor@^0.52` | `react@19` (peer dep unmet) | Use `4.7.0-rc.0` only if on React 19 |
| `y-monaco@0.1.6` | `yjs@^13.3.1`, `monaco-editor@>=0.20.0` | No known incompatibilities | Last release July 2024; stable |
| `next-auth@5.0.0-beta.25+` | `next@>=14.0`, `@auth/prisma-adapter@^1` | `next-auth@4.x` adapter packages | `@next-auth/prisma-adapter` is dead; use `@auth/prisma-adapter` |
| `socket.io@4.8.3` | `express@^4.21` | `express@5` (untested) | Socket.io ships its own types; no `@types/socket.io` needed |
| `@xterm/xterm@5.x` | React 18+, SSR-disabled | `xterm` (unscoped, deprecated) | Must import as `@xterm/xterm`, not `xterm` |
| `tailwindcss@3.4` | `shadcn/ui` (stable), Next.js 15 | shadcn with `tailwindcss@4` (shadcn v4 not shipped) | shadcn stable depends on v3 config format |
| `prisma@6.x` | PostgreSQL 14-16, Node.js 18+ | Prisma 5 peer deps | 7.x exists but is a major rewrite; 6.x is stable default |

---

## Configuration Details

### 1. Y.js + Hocuspocus + y-monaco Compatibility

The key constraint: **all packages in the Y.js ecosystem must share the same `yjs` instance**. In an npm monorepo, the risk is that different workspaces hoist different versions. Enforce a single version:

```json
// root package.json
{
  "overrides": {
    "yjs": "^13.6.15"
  }
}
```

Hocuspocus `3.x` explicitly requires `yjs@^13.6.8` as a peer dependency. `y-monaco@0.1.6` requires `yjs@^13.3.1`. `y-websocket@1.5.x` (stable) ships yjs as a peer. All three ranges overlap at `13.6.15` — this is the safe pin.

Do NOT use `@hocuspocus/server@4.0.0-rc.0`. It depends on `@y/y` (the unreleased rebranded yjs package), which is incompatible with the stable ecosystem.

### 2. Next.js 15 + Monaco Editor (SSR Fix)

Monaco Editor is Electron-native and cannot run server-side. In Next.js 15 App Router, `dynamic(..., { ssr: false })` must be called inside a `"use client"` component — it cannot be called in a Server Component. Failing to do this causes a build error.

Pattern:

```tsx
// components/editor-wrapper.tsx
"use client";
import dynamic from "next/dynamic";

const MonacoEditor = dynamic(
  () => import("./monaco-editor-inner"),
  { ssr: false, loading: () => <div>Loading editor...</div> }
);

export default MonacoEditor;
```

```tsx
// components/monaco-editor-inner.tsx
"use client";
import Editor from "@monaco-editor/react";
// ... y-monaco setup here
```

**Turbopack incompatibility**: Monaco Editor is confirmed broken with Turbopack (tracked issue in vercel/next.js#72613). Always use webpack dev server (`next dev` without `--turbopack`) for this project.

### 3. NextAuth.js v5 Setup vs v4

Install with beta tag — v5 will not install otherwise:

```bash
npm install next-auth@beta @auth/prisma-adapter
```

**File structure changes:**

```
# v4 style (do NOT use)
pages/api/auth/[...nextauth].ts

# v5 style (use this)
auth.ts                          # root config, exports { auth, handlers, signIn, signOut }
app/api/auth/[...nextauth]/route.ts  # thin: export { GET, POST } from "@/auth"
middleware.ts                    # export { auth as middleware } from "@/auth"
```

**Environment variables:**

```bash
# v4 used NEXTAUTH_SECRET and NEXTAUTH_URL
# v5 uses AUTH_SECRET (required) and AUTH_URL (often auto-detected)
AUTH_SECRET="your-secret-here"           # required, replaces NEXTAUTH_SECRET
AUTH_GITHUB_ID="..."                     # auto-detected by provider
AUTH_GITHUB_SECRET="..."                 # auto-detected by provider
# AUTH_URL not required in most deployments (auto-detected)
```

**API changes:**

```ts
// v4: getServerSession(authOptions)
// v5: auth() — no args in Server Components
import { auth } from "@/auth";
const session = await auth();

// v4: NextAuthOptions type
// v5: NextAuthConfig type
import type { NextAuthConfig } from "next-auth";
```

**Adapter scope change:**

```bash
# v4 (deprecated, do not use)
npm install @next-auth/prisma-adapter

# v5 (correct)
npm install @auth/prisma-adapter
```

### 4. Hocuspocus + SQLite Persistence

```ts
// apps/collab-server/src/index.ts
import { Server } from "@hocuspocus/server";
import { SQLite } from "@hocuspocus/extension-sqlite";

const server = Server.configure({
  port: 3001,
  extensions: [
    new SQLite({
      database: "collab.sqlite",  // file path, relative to CWD
      // schema: custom SQL string (optional)
      // fetch: async ({ documentName }) => { ... }  (optional override)
      // store: async ({ documentName, state }) => { ... }  (optional override)
    }),
  ],
  async onAuthenticate(data) {
    // Validate connection token
  },
});

server.listen();
```

Default schema creates `documents(name VARCHAR UNIQUE, data BLOB)`. The default is `:memory:` — you MUST pass a filename or data is lost on restart.

**Persistence note:** SQLite stores raw Y.doc binary (Uint8Array). It does NOT store the decoded document content. This is intentional — Hocuspocus reconstructs document state from the binary on reconnect.

### 5. npm Workspaces + TypeScript Path Aliases

**Root `package.json`:**

```json
{
  "workspaces": [
    "apps/*",
    "packages/*"
  ],
  "overrides": {
    "yjs": "^13.6.15"
  }
}
```

**Root `tsconfig.json` (base, referenced by all):**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "declaration": true,
    "composite": true,
    "incremental": true,
    "esModuleInterop": true,
    "skipLibCheck": true
  }
}
```

**`packages/shared/package.json`:**

```json
{
  "name": "@itecify/shared",
  "version": "0.0.1",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "import": "./dist/index.js",
      "types": "./dist/index.d.ts"
    }
  }
}
```

**How other workspaces consume shared:**

```json
// apps/web/package.json dependencies
{
  "dependencies": {
    "@itecify/shared": "*"
  }
}
```

```json
// apps/web/tsconfig.json
{
  "extends": "../../tsconfig.json",
  "compilerOptions": {
    "paths": {
      "@itecify/shared": ["../../packages/shared/src/index.ts"]
    }
  },
  "references": [{ "path": "../../packages/shared" }]
}
```

**Critical:** The `paths` alias pointing to `src/` (not `dist/`) is only correct for the TypeScript compiler. At runtime (Next.js, ts-node), the workspace symlink resolves through `main`/`exports` in `package.json`, which must point to compiled `dist/`. Build `packages/shared` before running dependent apps, or use `tsx` with path aliases for dev.

---

## Alternatives Considered

| Recommended | Alternative | Why Not |
|-------------|-------------|---------|
| `@hocuspocus/server` | `y-websocket-server` | Hocuspocus has auth hooks, extensions, persistence built in; y-websocket-server is bare-bones |
| `@hocuspocus/extension-sqlite` | `@hocuspocus/extension-database` + pg | SQLite is zero-config for Y.doc state; Postgres already handles user/project data — no reason to double-up |
| `y-monaco@0.1.6` | Custom Y.Text binding | y-monaco handles undo/redo management and selection awareness correctly; manual binding is error-prone |
| `next-auth@beta` (v5) | `next-auth@4` | v4 does not have first-class App Router support; requires awkward `getServerSession(authOptions)` pattern everywhere |
| `socket.io@4.8` | `ws` directly | Socket.io adds rooms, namespaces, reconnection logic, and TypeScript event types; ws is too low-level for this use case |
| `@xterm/xterm@5` | `xterm@5` (unscoped) | Unscoped `xterm` package is deprecated and unmaintained; `@xterm/xterm` is the official successor |
| `tailwindcss@3.4` | `tailwindcss@4` | shadcn/ui stable components are built on Tailwind v3 CSS variable system; v4 migration requires shadcn-level rewrite |
| `prisma@6` | `prisma@7` | Prisma 7 (Dec 2025) is a major rewrite (Rust-free); 6.x is battle-tested; evaluate 7.x after initial scaffold |
| `express@4` | `express@5` | Express 5 was released but Socket.io and most middleware have not been tested against it; stay on 4 |

---

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| `@hocuspocus/server@4.0.0-rc.0` | RC; requires `@y/y` not yet on stable npm | `@hocuspocus/server@^3.4.4` |
| `y-websocket@3.0.0` (for server use) | v3 removed the server; server is now a separate `y-websocket-server` package | For this project the server is Hocuspocus, not y-websocket-server |
| `y-websocket@4.0.0-rc.1` | RC; requires `@y/y` | `y-websocket@^1.5.x` (stable client) |
| `react@19` | `@monaco-editor/react@4.6.0` peer dep does not include React 19; only RC 4.7.0-rc.0 supports it | `react@^18.3.0` until `@monaco-editor/react` ships stable React 19 support |
| `tailwindcss@4` | shadcn/ui stable has not shipped Tailwind v4 support; component styles break | `tailwindcss@3.4` |
| `@next-auth/prisma-adapter` | Deprecated v4 adapter; no longer maintained | `@auth/prisma-adapter` |
| `xterm` (unscoped npm) | Deprecated, last update 2023 | `@xterm/xterm@^5.5` |
| Turbopack (`next dev --turbopack`) | Monaco Editor is broken with Turbopack (confirmed open issue) | Standard webpack dev mode (`next dev`) |
| `@types/socket.io` | Socket.io v3+ ships its own type declarations | Remove if present; conflicts with built-in types |
| `next-auth@latest` (not beta) | Installing without `@beta` gets v4 which is App Router-incompatible | `next-auth@beta` |

---

## Stack Patterns by Variant

**If building the collab server as ESM:**
- Set `"type": "module"` in `apps/collab-server/package.json`
- Use `"module": "ESNext"` and `"moduleResolution": "Bundler"` in tsconfig
- Hocuspocus 3.x ships dual CJS/ESM; no issues

**If adding rate limiting to Hocuspocus connections:**
- Use `onConnect` hook to reject connections, not Express middleware (Hocuspocus handles its own upgrade)
- Hocuspocus does not use Express; it manages its own `http.Server`

**If AI peer needs to write to a Y.Doc without a WebSocket connection:**
- Use `Y.applyUpdate(doc, update)` with an in-process Y.Doc (no WebSocket needed)
- Hocuspocus exposes a `getDocument(name)` hook for server-side direct manipulation

**If deploying to a cloud environment (not dev):**
- SQLite does not work on ephemeral filesystems (Fly.io, Railway without volume, Vercel)
- Switch `@hocuspocus/extension-sqlite` to `@hocuspocus/extension-database` with a Postgres connection
- All other stack choices remain the same

---

## Sources

- [y-monaco GitHub — package.json](https://github.com/yjs/y-monaco/blob/master/package.json) — peer deps: `yjs@^13.3.1`, `monaco-editor@>=0.20.0`, version 0.1.6 (HIGH confidence)
- [y-websocket GitHub releases](https://github.com/yjs/y-websocket/releases) — v3.0.0 stable (server removed), v4.0.0-rc.1 requires `@y/y` (HIGH confidence)
- [Hocuspocus server package.json](https://github.com/ueberdosis/hocuspocus/blob/main/packages/server/package.json) — `yjs@^13.6.8` peer dep, v4.0.0-rc.0 (HIGH confidence; RC noted)
- [Hocuspocus SQLite docs](https://tiptap.dev/docs/hocuspocus/server/extensions/sqlite) — configuration options (HIGH confidence)
- [authjs.dev — Migrating to v5](https://authjs.dev/getting-started/migrating-to-v5) — v4→v5 breaking changes (HIGH confidence)
- [@monaco-editor/react compatibility](https://www.npmpeer.dev/packages/@monaco-editor/react/compatibility) — React 18 requires v4.6.0, React 19 requires v4.7.0-rc.0 (MEDIUM confidence)
- [@anthropic-ai/sdk npm](https://www.npmjs.com/package/@anthropic-ai/sdk) — v0.80.0 latest (HIGH confidence)
- [socket.io npm](https://www.npmjs.com/package/socket.io) — v4.8.3 latest (HIGH confidence)
- [shadcn/ui Next.js install](https://ui.shadcn.com/docs/installation/next) — Tailwind v3 is current stable target (MEDIUM confidence)
- [Monaco Editor + Turbopack issue](https://github.com/vercel/next.js/issues/72613) — confirmed broken (HIGH confidence)
- [Next.js 15 ssr:false discussion](https://github.com/vercel/next.js/discussions/72236) — must wrap in `"use client"` (HIGH confidence)
- [Prisma blog — Prisma 7](https://www.prisma.io/blog/announcing-prisma-orm-7-0-0) — v7 exists, v6 stable baseline (MEDIUM confidence)
- [ollama npm](https://www.npmjs.com/package/ollama) — v0.6.3 (HIGH confidence)

---
*Stack research for: iTECify real-time collaborative coding sandbox*
*Researched: 2026-03-28*
