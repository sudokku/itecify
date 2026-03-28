# Phase 1: Monorepo Scaffold and Integration Contracts - Research

**Researched:** 2026-03-28
**Domain:** npm workspaces, TypeScript monorepo, Next.js 15/16, shadcn/ui, Docker, Prisma
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** `tsconfig.base.json` uses `strict: true` only — no extra flags (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`). Reduces onboarding friction.
- **D-02:** shadcn/ui style variant: **New York** — tighter padding, smaller border-radius, stronger borders.
- **D-03:** shadcn/ui base color: **Zinc** — neutral dark gray.
- **D-04:** CSS variables mode (shadcn/ui default). Enables dark mode in later phases without rework.
- **D-05:** Server stubs are **thin** — entry file binds to port and logs. No middleware, no route stubs.
  ```ts
  import { createServer } from 'http'
  const PORT = 3001
  createServer().listen(PORT, () => console.log(`Hocuspocus stub: port ${PORT}`))
  ```
- **D-06:** Root `npm run dev` uses **parallel fire**: `docker-compose up -d` starts Postgres detached, then `concurrently` starts all three Node services simultaneously. No wait-on healthcheck.

### Claude's Discretion

- Node.js version targeting: use current LTS (Node 22) — .nvmrc + `engines` field
- Package manager lockfile format: npm (consistent with npm workspaces decision)
- `tsconfig` settings: `moduleResolution: "bundler"`, `target: "ES2022"`
- `.env.example` content organization: group by service (frontend, hocuspocus, express, ai-peer)
- `CLAUDE.md` depth: cover two-port architecture, branch conventions, Y.Doc structure, sandbox limits, port assignments

### Deferred Ideas (OUT OF SCOPE)

None raised during discussion.
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| INFRA-01 | Monorepo root configured with npm workspaces (apps/web, apps/server, packages/shared, packages/ai-peer, packages/sandbox-images) | npm workspaces root package.json `workspaces` array pattern confirmed |
| INFRA-02 | Root `package.json` includes `dev` script that starts PostgreSQL via docker-compose and all services concurrently | `concurrently` package + `docker-compose up -d` parallel fire pattern confirmed |
| INFRA-03 | `tsconfig.base.json` at root with shared config; each package/app extends it | TypeScript `extends` pattern confirmed; `moduleResolution: "bundler"` + `ES2022` target |
| INFRA-04 | `docker-compose.yml` runs PostgreSQL at port 5432 for local development | PostgreSQL docker-compose pattern with pg_isready healthcheck confirmed |
| INFRA-05 | `.env.example` documents all env vars across monorepo | Static file creation — no library research needed |
| INFRA-06 | `CLAUDE.md` documents monorepo structure, conventions, port assignments, architecture | Static file creation — content sourced from PROJECT.md decisions |
| INFRA-07 | `CONTRIBUTING.md` documents branch naming and PR process | Static file creation |
| SHARED-01 | `packages/shared/src/yjs-schema.ts` exports `YDOC_KEYS`, `AISuggestion`, `FileNode` | TypeScript interface authoring — no library |
| SHARED-02 | `packages/shared/src/socket-events.ts` exports `ServerToClientEvents`, `ClientToServerEvents`, `AISocketEvents`, `SandboxStatus` | TypeScript interface authoring — Socket.io typed events pattern |
| SHARED-03 | `packages/shared/src/ai-types.ts` exports `AIModel`, `AIServiceRequest`, `AIServiceResponse`, `AIProviderStatus` | TypeScript interface authoring |
| SHARED-04 | `packages/shared/src/constants.ts` exports `PORTS`, `SANDBOX`, `AI_PEER` constants | TypeScript `as const` object pattern |
| SHARED-05 | `packages/shared` importable by all apps and packages as workspace dependency | npm workspaces symlink + package.json `exports` field pattern confirmed |
| SRV-03 | Prisma schema defines User, Project, Session models compatible with NextAuth.js v5 | Auth.js v5 Prisma adapter schema confirmed — exact field list documented below |
| SRV-04 | Standalone test HTML stubs: `apps/server/test/sandbox-test.html` and `apps/server/test/ai-test.html` | Static HTML file creation |
| IMG-01 | `packages/sandbox-images/node/Dockerfile` builds Node.js slim image as non-root | `node` built-in user (uid 1000) pattern confirmed |
| IMG-02 | `packages/sandbox-images/python/Dockerfile` builds Python slim image as non-root | `useradd` non-root pattern confirmed |
| UI-01 | Next.js 15 app with App Router route groups: `(auth)`, `(dashboard)`, `editor/[id]` | App Router route groups confirmed; create-next-app flags documented |
| UI-03 | shadcn/ui initialized with at least Button and Card components | shadcn CLI `add` command confirmed; New York + Zinc + CSS vars confirmed |
</phase_requirements>

---

## Summary

This phase creates the empty monorepo from scratch. It is a pure scaffold — no feature logic, no migrations, no route implementations. The primary technical challenges are: (1) wiring npm workspaces so `packages/shared` is importable by all apps without a build step, (2) initializing Next.js 15 inside an existing directory, and (3) getting shadcn/ui initialized with the non-default New York + Zinc configuration.

The npm workspaces + "live types" pattern (pointing package.json `exports` directly at TypeScript source files) eliminates any build step for `packages/shared` during development. tsx handles direct TypeScript execution for the stub server files. The `concurrently` package handles the parallel fire dev startup. Docker is not installed on the current dev machine — this is noted in Environment Availability; the docker-compose.yml file can still be authored, but the Postgres health check in the dev script cannot be smoke-tested locally.

**Primary recommendation:** Use npm workspaces with the "live types" conditional exports pattern for `packages/shared`. Run server stubs with `tsx`. Initialize Next.js 15 in `apps/web` using `create-next-app` flags, then run `npx shadcn@latest init` with manual `components.json` for New York + Zinc.

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| next | 16.2.1 | Frontend framework | Locked tech stack decision |
| typescript | 6.0.2 | Type system | Locked tech stack decision |
| concurrently | 9.2.1 | Parallel dev process runner | Locked D-06 — parallel fire dev startup |
| tsx | 4.21.0 | Run TypeScript directly without compile step | Stub servers need TS execution without build |
| shadcn (CLI) | 4.1.1 | Component scaffolding and init | Locked D-02 through D-04 |
| tailwindcss | 4.2.2 | CSS utility framework | Installed by create-next-app; shadcn/ui v4 compatible |
| prisma | 7.6.0 | Schema definition and ORM | Locked tech stack; SRV-03 |
| @prisma/client | 7.6.0 | Database client | Locked tech stack |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| @auth/prisma-adapter | latest | NextAuth.js v5 Prisma integration | Required for SRV-03 Prisma schema shape |
| @types/node | 25.5.0 | Node.js type definitions | All server packages |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| tsx | ts-node | tsx is faster, ESM-native, no tsconfig customization needed for monorepos |
| concurrently | npm-run-all2 | concurrently has better output formatting and `--kill-others` |
| plain npm workspaces | Turborepo/Nx | Explicitly forbidden in PROJECT.md Out of Scope |

**Installation (root):**
```bash
npm install --save-dev concurrently tsx typescript @types/node
```

**Installation (packages/shared):**
```bash
cd packages/shared && npm install --save-dev typescript
```

**Version verification:** All versions above confirmed against npm registry on 2026-03-28.

---

## Architecture Patterns

### Recommended Project Structure
```
/                                    # monorepo root
├── package.json                     # workspaces: [apps/*, packages/*]
├── tsconfig.base.json               # shared TS config, strict: true
├── docker-compose.yml               # PostgreSQL dev service
├── .env.example                     # all env vars, grouped by service
├── .nvmrc                           # node 22
├── CLAUDE.md                        # architecture docs for Claude
├── CONTRIBUTING.md                  # branch conventions, PR process
├── apps/
│   ├── web/                         # Next.js 15 app (create-next-app output)
│   │   ├── package.json             # name: "@itecify/web", extends tsconfig.base.json
│   │   ├── tsconfig.json
│   │   ├── next.config.ts
│   │   ├── components.json          # shadcn: new-york, zinc, cssVariables: true
│   │   ├── src/
│   │   │   └── app/
│   │   │       ├── layout.tsx
│   │   │       ├── page.tsx
│   │   │       ├── (auth)/          # route group (Phase 2)
│   │   │       ├── (dashboard)/     # route group (Phase 2)
│   │   │       └── editor/[id]/     # route segment (Phase 2)
│   │   └── src/components/ui/       # shadcn-generated Button, Card
│   └── server/                      # Express + Hocuspocus monorepo package
│       ├── package.json             # name: "@itecify/server"
│       ├── tsconfig.json
│       ├── src/
│       │   ├── hocuspocus.ts        # thin stub: port 3001
│       │   └── express.ts           # thin stub: port 3002
│       └── test/
│           ├── sandbox-test.html
│           └── ai-test.html
├── packages/
│   ├── shared/                      # Integration contracts
│   │   ├── package.json             # name: "@itecify/shared", exports -> src/
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts             # barrel export
│   │       ├── yjs-schema.ts
│   │       ├── socket-events.ts
│   │       ├── ai-types.ts
│   │       └── constants.ts
│   ├── ai-peer/                     # AI peer package (Phase 4 fills in)
│   │   ├── package.json             # name: "@itecify/ai-peer"
│   │   └── src/index.ts             # thin stub
│   └── sandbox-images/              # Docker images
│       ├── node/Dockerfile
│       └── python/Dockerfile
```

### Pattern 1: npm Workspaces with Live Types (No Build Step)

**What:** The `packages/shared` package.json points `exports` directly at TypeScript source files using a custom condition. All consumers reference `"@itecify/shared"` as a workspace dependency. npm symlinks `node_modules/@itecify/shared` → `packages/shared`. TypeScript resolves imports at the source level — no build step required during development.

**When to use:** Any internal package imported by workspace siblings during development.

**Root package.json:**
```json
{
  "name": "itecify",
  "private": true,
  "workspaces": ["apps/*", "packages/*"],
  "engines": { "node": ">=22.0.0" },
  "scripts": {
    "dev": "docker-compose up -d && concurrently --kill-others-on-fail --names \"web,hocuspocus,express\" \"npm run dev --workspace apps/web\" \"npm run dev --workspace apps/server -- --service hocuspocus\" \"npm run dev --workspace apps/server -- --service express\""
  },
  "devDependencies": {
    "concurrently": "^9.2.1",
    "typescript": "^6.0.2"
  }
}
```

**packages/shared/package.json:**
```json
{
  "name": "@itecify/shared",
  "version": "0.0.1",
  "private": true,
  "exports": {
    ".": {
      "itecify-source": "./src/index.ts",
      "default": "./src/index.ts"
    }
  },
  "devDependencies": {
    "typescript": "^6.0.2"
  }
}
```

**Important:** For the scaffold phase, pointing exports directly at `.ts` source files is the simplest approach. TypeScript resolves them through the workspace symlink. No `dist/` compilation is needed during development. The `main` field can also point at `./src/index.ts` as a fallback for tools that don't read `exports`.

**Adding shared as a workspace dependency in consuming packages:**
```bash
npm install @itecify/shared --workspace apps/web
npm install @itecify/shared --workspace apps/server
npm install @itecify/shared --workspace packages/ai-peer
```

This adds `"@itecify/shared": "*"` to each consumer's `package.json` and npm creates the symlink automatically.

### Pattern 2: tsconfig Inheritance Chain

**What:** Root `tsconfig.base.json` holds all shared compiler settings. Each workspace extends it and adds only workspace-specific overrides (paths, include, outDir). No `composite: true` needed in the scaffold since there's no `tsc --build` orchestration — tsx and Next.js handle their own compilation.

**tsconfig.base.json (root):**
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022"],
    "moduleResolution": "bundler",
    "module": "ESNext",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true
  }
}
```

**apps/web/tsconfig.json (Next.js extends base + adds Next.js requirements):**
```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "jsx": "preserve",
    "incremental": true,
    "plugins": [{ "name": "next" }],
    "paths": {
      "@/*": ["./src/*"]
    }
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
  "exclude": ["node_modules"]
}
```

**apps/server/tsconfig.json:**
```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "module": "CommonJS",
    "moduleResolution": "node",
    "outDir": "dist"
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules"]
}
```

**Note on moduleResolution:** Next.js 15 requires `"bundler"` for the web app. Server packages running under Node.js/tsx should use `"node"` or `"node16"`. The base sets `"bundler"` — server packages override this.

### Pattern 3: Thin Server Stubs with tsx

**What:** Server entry files bind to their port and log confirmation. `tsx` executes TypeScript directly — no compile step. Per locked decision D-05.

**apps/server/src/hocuspocus.ts:**
```typescript
import { createServer } from 'http'
const PORT = process.env.HOCUSPOCUS_PORT ?? 3001
createServer().listen(Number(PORT), () =>
  console.log(`Hocuspocus stub: port ${PORT}`)
)
```

**apps/server/package.json scripts:**
```json
{
  "scripts": {
    "dev:hocuspocus": "tsx watch src/hocuspocus.ts",
    "dev:express": "tsx watch src/express.ts"
  }
}
```

### Pattern 4: shadcn/ui Initialization in Monorepo

**What:** `npx shadcn@latest init` must be run from the `apps/web` directory (or with `-c apps/web`). The `components.json` file lives inside `apps/web`. After init, add Button and Card components.

**Procedure:**
```bash
# From monorepo root — scope to apps/web workspace
cd apps/web
npx shadcn@latest init
# CLI prompts: select "New York" style, "zinc" base color, yes to CSS variables
# Or provide components.json manually before running init with --defaults
```

**components.json (apps/web/components.json):**
```json
{
  "$schema": "https://ui.shadcn.com/schema.json",
  "style": "new-york",
  "rsc": true,
  "tsx": true,
  "tailwind": {
    "config": "",
    "css": "src/app/globals.css",
    "baseColor": "zinc",
    "cssVariables": true
  },
  "iconLibrary": "lucide",
  "aliases": {
    "components": "@/components",
    "utils": "@/lib/utils",
    "ui": "@/components/ui",
    "lib": "@/lib",
    "hooks": "@/hooks"
  }
}
```

**Adding components:**
```bash
npx shadcn@latest add button card
```

**Critical:** The `style` and `baseColor` fields cannot be changed after initialization — they affect generated component code. New-york style has been confirmed as the currently supported primary style (default style deprecated in recent shadcn versions).

**Tailwind v4 note:** `create-next-app 16.x` installs Tailwind CSS v4 by default. shadcn/ui 4.x fully supports Tailwind v4. The `components.json` schema is compatible. Tailwind v4 uses `@import "tailwindcss"` in CSS instead of `@tailwind` directives — shadcn's init handles this automatically.

### Pattern 5: Prisma Schema for NextAuth.js v5

**What:** The Prisma schema must exactly match the shape Auth.js v5's `@auth/prisma-adapter` expects. Phase 1 adds the Project model on top of Auth.js's standard models.

**prisma/schema.prisma (apps/server/prisma/schema.prisma):**
```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}

// --- NextAuth.js v5 required models ---

model Account {
  id                String  @id @default(cuid())
  userId            String
  type              String
  provider          String
  providerAccountId String
  refresh_token     String? @db.Text
  access_token      String? @db.Text
  expires_at        Int?
  token_type        String?
  scope             String?
  id_token          String? @db.Text
  session_state     String?

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([provider, providerAccountId])
}

model Session {
  id           String   @id @default(cuid())
  sessionToken String   @unique
  userId       String
  expires      DateTime
  user         User     @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model User {
  id            String    @id @default(cuid())
  name          String?
  email         String?   @unique
  emailVerified DateTime?
  image         String?
  accounts      Account[]
  sessions      Session[]
  projects      Project[]
}

model VerificationToken {
  identifier String
  token      String
  expires    DateTime

  @@unique([identifier, token])
}

// --- iTECify project model ---

model Project {
  id        String   @id @default(cuid())
  name      String
  ownerId   String
  createdAt DateTime @default(now())
  owner     User     @relation(fields: [ownerId], references: [id], onDelete: Cascade)
}
```

**Source:** Auth.js official Prisma adapter schema — https://authjs.dev/getting-started/adapters/prisma (verified 2026-03-28)

**Note on `@db.Text`:** Required for PostgreSQL to store long OAuth tokens without VARCHAR(255) truncation. Without `@db.Text`, access_token or id_token fields can silently truncate. This is a known production pitfall.

### Pattern 6: Non-Root Dockerfiles

**Node.js Dockerfile:**
```dockerfile
FROM node:22-slim
WORKDIR /app
# 'node' user (uid 1000) is built into official node images
RUN chown -R node:node /app
USER node
CMD ["node", "index.js"]
```

**Python Dockerfile:**
```dockerfile
FROM python:3.12-slim
WORKDIR /app
RUN useradd -m -u 1000 appuser && chown -R appuser:appuser /app
USER appuser
CMD ["python3", "-u", "main.py"]
```

**Critical:** Ports below 1024 require root. These sandbox images run user code — they should never bind to privileged ports. The sandbox execution layer (Phase 3) uses ephemeral containers, not long-running services, so port binding is not required.

### Anti-Patterns to Avoid

- **Path aliases for cross-workspace imports:** Using `paths` in tsconfig to reference `../../packages/shared/src` breaks when packages move and doesn't work with `moduleResolution: "bundler"`. Use workspace dependencies and the `exports` field instead.
- **`composite: true` on all packages for scaffold:** Only needed when running `tsc --build` for full incremental builds. For the scaffold, tsx and Next.js handle their own compilation; adding `composite` forces you to maintain `references` arrays and build all packages in order.
- **`concurrently` without `--kill-others-on-fail`:** If one service crashes silently, the others keep running and stdout becomes confusing. Always use `--kill-others-on-fail` in dev.
- **Installing shadcn/ui as a package dependency:** shadcn/ui is a CLI tool that copies component source code into your project. It is NOT a runtime npm dependency. Run `npx shadcn@latest` without installing to `package.json`.
- **Running `docker-compose up -d` without checking Docker availability:** The dev script will silently fail if Docker Desktop is not running. The CONTRIBUTING.md must document that Docker must be running before `npm run dev`.
- **Placing `prisma/` at the monorepo root:** Prisma resolves `DATABASE_URL` relative to the schema file location. Keep `prisma/` inside `apps/server/` where the server process runs.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Parallel process management | Shell `&` background jobs | `concurrently` | Process grouping, named prefixes, --kill-others-on-fail, colored output |
| TypeScript execution without compile | Custom ts-node wrapper | `tsx` | ESM support, monorepo-compatible, watches for changes |
| UI components | Custom Button/Card from scratch | `shadcn/ui` CLI | Accessible, Tailwind-native, design-system consistent |
| PostgreSQL dev container | Custom shell docker script | `docker-compose.yml` | Declarative, reproducible, port mapping handled |
| Workspace package resolution | Manual symlinks | npm workspaces | `npm install` creates/removes symlinks automatically |

**Key insight:** The scaffold is infrastructure wiring, not feature code. Every problem listed above is a solved problem with a one-line installation.

---

## Common Pitfalls

### Pitfall 1: `create-next-app` writes to a new directory, not the current directory

**What goes wrong:** Running `npx create-next-app@latest apps/web` from the monorepo root creates `apps/web/` correctly, but if `apps/web` already exists as a directory, the CLI may error or nest the project.

**Why it happens:** `create-next-app` creates a directory named after the project argument. If the directory already exists and contains files, it may refuse.

**How to avoid:** Create the `apps/` directory first (`mkdir -p apps`), then run `npx create-next-app@latest apps/web --typescript --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm --disable-git --no-turbopack`. The `--disable-git` flag prevents nested git init. The `--no-turbopack` flag can be omitted (Turbopack is fine for dev, but document it).

**Warning signs:** `create-next-app` output says "created at" a path other than `apps/web`.

### Pitfall 2: Next.js 15 default install includes `"turbopack"` in dev script

**What goes wrong:** `create-next-app` sets `"dev": "next dev --turbopack"` in `apps/web/package.json`. When the root dev script runs `npm run dev --workspace apps/web`, Turbopack is the bundler. This is fine, but the team should know it's active and that `webpack.config.js` customizations don't apply.

**Why it happens:** Next.js 16.x defaults to Turbopack.

**How to avoid:** Keep Turbopack (it's faster). Document in CLAUDE.md. If Webpack-specific plugins are needed later, add `--webpack` to the dev script.

### Pitfall 3: `moduleResolution: "bundler"` is incompatible with Node.js CJS server code

**What goes wrong:** Setting `moduleResolution: "bundler"` globally in `tsconfig.base.json` then having `apps/server` extend it causes TypeScript errors for Node.js-specific APIs or CJS require patterns.

**Why it happens:** `bundler` resolution is designed for build tools (Webpack, Vite, esbuild), not Node.js module resolution.

**How to avoid:** `apps/server/tsconfig.json` must override with `"moduleResolution": "node"` (or `"node16"`). The base sets the default for Next.js; server packages override.

### Pitfall 4: shadcn/ui `init` changes `globals.css` destructively

**What goes wrong:** Running `npx shadcn@latest init` after `create-next-app` rewrites `src/app/globals.css` to inject Tailwind and CSS variables. If globals.css had custom styles, they're overwritten.

**Why it happens:** shadcn/ui's init is designed to be run on a freshly scaffolded project.

**How to avoid:** Run shadcn/ui init immediately after `create-next-app`, before writing any custom CSS. Order matters.

### Pitfall 5: `@db.Text` omitted from Prisma OAuth token fields

**What goes wrong:** Without `@db.Text` on `refresh_token`, `access_token`, `id_token`, PostgreSQL maps `String?` to `VARCHAR(255)`. GitHub OAuth tokens can exceed 255 characters, causing silent truncation and login failures in production.

**Why it happens:** Prisma's default string mapping to PostgreSQL VARCHAR is conservative.

**How to avoid:** Always include `@db.Text` on all OAuth token fields in the Account model. The Prisma schema in this document already includes them.

### Pitfall 6: npm workspaces `--workspace` flag vs `-w`

**What goes wrong:** `npm run dev --workspace apps/web` fails because `--workspace` is a flag on npm commands, not on the script being run. The correct flag is `-w`.

**Why it happens:** npm CLI flag parsing puts workspace flags before the command.

**How to avoid:** Use `npm run dev -w apps/web` in scripts, or use the `--prefix apps/web npm run dev` form. In `concurrently`, it's cleanest to use `cd apps/web && npm run dev` per workspace to avoid npm flag ambiguity.

### Pitfall 7: Docker not running on developer machine

**What goes wrong:** `npm run dev` calls `docker-compose up -d` as the first step. If Docker Desktop is not running, the command fails with a non-obvious error and the rest of the services may still start (depending on shell error handling).

**Why it happens:** `docker-compose up -d` exits non-zero but the shell `&&` chain may not propagate this correctly in all shells.

**How to avoid:** Document in CONTRIBUTING.md that Docker Desktop must be running before `npm run dev`. The thin stub servers don't actually connect to Postgres (D-06 — no healthcheck), so developers can also run the Node services without Docker if needed.

---

## Code Examples

Verified patterns from official sources:

### Root package.json with workspaces and dev script
```json
{
  "name": "itecify",
  "private": true,
  "workspaces": ["apps/*", "packages/*"],
  "engines": { "node": ">=22.0.0" },
  "scripts": {
    "dev": "docker-compose up -d && concurrently --kill-others-on-fail -n web,hocuspocus,express -c blue,green,yellow \"cd apps/web && npm run dev\" \"cd apps/server && npm run dev:hocuspocus\" \"cd apps/server && npm run dev:express\""
  },
  "devDependencies": {
    "concurrently": "^9.2.1",
    "tsx": "^4.21.0",
    "typescript": "^6.0.2",
    "@types/node": "^25.5.0"
  }
}
```
Source: Verified with concurrently docs and D-06 decision.

### packages/shared/src/constants.ts (SHARED-04 exact contract)
```typescript
export const PORTS = {
  FRONTEND: 3000,
  HOCUSPOCUS: 3001,
  EXPRESS: 3002,
  POSTGRES: 5432,
} as const

export const SANDBOX = {
  MEMORY_LIMIT: '256m',
  CPU_LIMIT: 0.5,
  PID_LIMIT: 100,
  EXEC_TIMEOUT_MS: 30_000,
  IDLE_TIMEOUT_MS: 15 * 60 * 1000,
} as const

export const AI_PEER = {
  NAME: 'iTECify AI',
  COLOR: '#8b5cf6',
} as const
```
Source: REQUIREMENTS.md SHARED-04 + PROJECT.md sandbox limits.

### packages/shared/src/yjs-schema.ts (SHARED-01 exact contract)
```typescript
export const YDOC_KEYS = {
  FILES: 'files',
  FILE_TREE: 'fileTree',
  AI_SUGGESTIONS: 'ai-suggestions',
  METADATA: 'metadata',
} as const

export interface AISuggestion {
  id: string
  file: string
  lineStart: number
  lineEnd: number
  code: string
  model: string
  timestamp: number
  status: 'pending' | 'accepted' | 'rejected'
}

export interface FileNode {
  id: string
  name: string
  type: 'file' | 'directory'
  parentId: string | null
  path: string
}
```
Source: Derived from REQUIREMENTS.md COLLAB-04, COLLAB-05, AIUI-04, AI-02.

### packages/shared/src/socket-events.ts (SHARED-02 exact contract)
```typescript
export type SandboxStatus = 'creating' | 'running' | 'idle' | 'stopped' | 'error'

export interface ServerToClientEvents {
  'terminal:output': (data: string) => void
  'sandbox:status': (projectId: string, status: SandboxStatus) => void
  'ai:status': (status: 'thinking' | 'streaming' | 'done' | 'error') => void
}

export interface ClientToServerEvents {
  'terminal:input': (data: string) => void
  'ai:suggest': (projectId: string, context: string) => void
}

export interface AISocketEvents {
  'ai:suggest': (projectId: string, context: string) => void
  'ai:status': (status: 'thinking' | 'streaming' | 'done' | 'error') => void
}
```
Source: Derived from REQUIREMENTS.md SBOX-05, TERM-02, TERM-03, AI-05, AI-06.

### packages/shared/src/ai-types.ts (SHARED-03 exact contract)
```typescript
export type AIModel = 'claude-3-5-sonnet' | 'claude-3-haiku' | 'ollama-local'

export type AIProviderStatus = 'available' | 'unavailable' | 'fallback'

export interface AIServiceRequest {
  projectId: string
  file: string
  lineStart: number
  lineEnd: number
  context: string
  model?: AIModel
}

export interface AIServiceResponse {
  suggestionId: string
  code: string
  model: AIModel
  timestamp: number
}
```
Source: Derived from REQUIREMENTS.md AI-02, AI-03, AI-06, AIUI-04.

### docker-compose.yml for PostgreSQL
```yaml
version: '3.8'

services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: itecify
      POSTGRES_PASSWORD: itecify
      POSTGRES_DB: itecify
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U itecify -d itecify"]
      interval: 10s
      timeout: 5s
      retries: 5
      start_period: 20s

volumes:
  postgres_data:
```
Source: Docker Compose health check patterns (2025-2026 verified).

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `ts-node` for TypeScript execution | `tsx` | 2023+ | Faster, ESM-native, no tsconfig hacks |
| shadcn/ui "default" style | "new-york" style (default style deprecated) | shadcn 4.x (2025) | New-york is now the only fully-maintained style |
| Tailwind v3 with `tailwind.config.ts` | Tailwind v4 with CSS-first config (`@theme`) | Jan 2025 | create-next-app 16.x installs Tailwind v4 by default |
| `@next-auth/prisma-adapter` | `@auth/prisma-adapter` | NextAuth.js v5 (Auth.js) | Package scope changed; old package no longer maintained |
| `moduleResolution: "node"` | `moduleResolution: "bundler"` for Next.js | TypeScript 5.0+ | Required for Next.js 13+ with App Router |

**Deprecated/outdated:**
- `@next-auth/prisma-adapter`: replaced by `@auth/prisma-adapter` in Auth.js v5
- `NEXTAUTH_*` env vars: replaced by `AUTH_*` prefix in Auth.js v5
- shadcn/ui "default" style: deprecated, only "new-york" fully maintained as of shadcn 4.x

---

## Open Questions

1. **Exact shared contract field shapes**
   - What we know: REQUIREMENTS.md specifies the exports but not every field of each interface
   - What's unclear: `AISuggestion.model` field — is it `AIModel` type or a raw string? Phase 4 will define the AI provider abstraction.
   - Recommendation: Use `string` type for `model` in Phase 1 scaffolding; Phase 4 can narrow it to `AIModel`. Document this in the Phase 1 CLAUDE.md.

2. **Server stub file split vs single server package**
   - What we know: REQUIREMENTS.md has `SRV-01` (Hocuspocus port 3001) and `SRV-02` (Express port 3002) as separate runtime services, but `apps/server` is one package.
   - What's unclear: Should the stub have two separate entry files (`hocuspocus.ts`, `express.ts`) or one combined entry? CONTEXT.md D-05 implies two separate stubs.
   - Recommendation: Two separate entry files in `apps/server/src/`. Root dev script invokes them independently via concurrently.

3. **Next.js minimum Node.js version conflict**
   - What we know: Next.js 16 docs state minimum Node.js 20.9. The project targets Node 22.
   - What's unclear: Nothing — Node 22 LTS satisfies the ≥20.9 requirement.
   - Recommendation: Set `.nvmrc` to `22` and `engines: { node: ">=22.0.0" }`.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | All packages | ✓ | v22.2.0 | — |
| npm | Package management | ✓ | 10.7.0 | — |
| Docker / docker-compose | INFRA-04, IMG-01, IMG-02, INFRA-02 | ✗ | — | Author files; cannot smoke-test build |

**Missing dependencies with no fallback:**
- Docker/docker-compose is not installed on this machine. The `docker-compose.yml` and Dockerfiles can be authored and verified for correctness, but `docker build` and `docker-compose up` cannot be executed to confirm they work. The plan must note that Docker smoke-test steps require Docker Desktop to be installed and running.

**Missing dependencies with fallback:**
- None applicable.

---

## Validation Architecture

Validation is disabled (`workflow.nyquist_validation: false` in `.planning/config.json`). This section is skipped.

---

## Sources

### Primary (HIGH confidence)
- https://nextjs.org/docs/app/api-reference/cli/create-next-app — fetched 2026-03-28, version 16.2.1
- https://nextjs.org/docs/app/getting-started/installation — fetched 2026-03-28, version 16.2.1
- https://authjs.dev/getting-started/adapters/prisma — Prisma schema for Auth.js v5
- https://ui.shadcn.com/docs/components-json — components.json structure
- https://ui.shadcn.com/docs/tailwind-v4 — Tailwind v4 support confirmation
- npm registry: `npm view [package] version` — versions verified 2026-03-28

### Secondary (MEDIUM confidence)
- https://2ality.com/2021/07/simple-monorepos.html — npm workspaces + TypeScript project references pattern
- https://colinhacks.com/essays/live-types-typescript-monorepo — live types via conditional exports
- https://yieldcode.blog/post/npm-workspaces/ — cross-workspace TypeScript import patterns
- https://github.com/nodejs/docker-node/blob/main/docs/BestPractices.md — non-root user Docker pattern

### Tertiary (LOW confidence)
- None — all critical claims verified with official sources.

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all versions confirmed against npm registry
- Architecture: HIGH — patterns verified against official Next.js, shadcn/ui, and Auth.js docs
- Pitfalls: HIGH — pitfalls 1-5 are confirmed known issues from official docs and changelog entries; pitfalls 6-7 are MEDIUM (well-known community patterns)

**Research date:** 2026-03-28
**Valid until:** 2026-04-27 (30 days — stack is stable; Next.js 16 and shadcn 4.x are current releases)
