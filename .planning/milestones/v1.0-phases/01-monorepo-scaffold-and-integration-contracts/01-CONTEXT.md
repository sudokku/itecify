# Phase 1: Monorepo Scaffold and Integration Contracts - Context

**Gathered:** 2026-03-28
**Status:** Ready for planning

<domain>
## Phase Boundary

Create the empty monorepo from scratch: npm workspaces structure (apps/web, apps/server, packages/shared, packages/ai-peer, packages/sandbox-images), TypeScript integration contracts in packages/shared/src, stub server entry files, Next.js 15 app with shadcn/ui initialized, and a root `npm run dev` command that starts all services.

**Scaffold only** — no feature logic, no route handler implementations, no database migrations. Just the skeleton every Phase 2/3/4 team imports from and builds on.

</domain>

<decisions>
## Implementation Decisions

### TypeScript Configuration
- **D-01:** `tsconfig.base.json` uses `strict: true` only — the standard strict bundle (strictNullChecks, noImplicitAny, strictFunctionTypes, etc). No extra flags (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`). Reduces onboarding friction for three parallel dev teams while maintaining type safety.

### shadcn/ui Theme
- **D-02:** Style variant: **New York** — tighter padding, smaller border-radius, stronger borders. Suits the dev-tool/IDE-like interface.
- **D-03:** Base color: **Zinc** — neutral dark gray. Doesn't compete with Monaco syntax highlighting colors.
- **D-04:** CSS variables mode (shadcn/ui default). Enables dark mode support in later phases without rework.

### Server Stub Depth
- **D-05:** Stubs are **thin** — entry file binds to port and logs confirmation. No real package imports, no middleware, no route stubs. Example:
  ```ts
  import { createServer } from 'http'
  const PORT = 3001
  createServer().listen(PORT, () => console.log(`Hocuspocus stub: port ${PORT}`))
  ```
  Dev teams (Phase 2 collab, Phase 3 sandbox) add real imports and logic as their first task.

### Dev Startup Strategy
- **D-06:** Root `npm run dev` uses **parallel fire**: `docker-compose up -d` starts Postgres detached, then `concurrently` starts all three Node services simultaneously. No wait-on healthcheck. Prisma/pg clients handle connection retries natively.

### Claude's Discretion
- Node.js version targeting (.nvmrc, engines field) — use current LTS (Node 22)
- Package manager lockfile format — npm (consistent with npm workspaces decision)
- tsconfig `moduleResolution: "bundler"` + `target: "ES2022"` (modern, matches Next.js 15 requirements)
- `.env.example` content organization — group by service (frontend, hocuspocus, express, ai-peer)
- CLAUDE.md depth — cover two-port architecture, branch conventions, Y.Doc structure, sandbox limits, and port assignments

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

No external specs or ADRs exist yet — this is a greenfield scaffold. All decisions are captured in this CONTEXT.md and in the project files below.

### Project Definition
- `.planning/PROJECT.md` — Tech stack constraints, two-port architecture decision, npm workspaces decision, Out of Scope items
- `.planning/REQUIREMENTS.md` — INFRA-01 through SHARED-05, SRV-03, SRV-04, IMG-01, IMG-02, UI-01, UI-03 — exact contracts for what each file must export

### Phase 1 Success Criteria (from ROADMAP.md)
1. `npm run dev` starts Postgres, Hocuspocus stub, Express stub with no errors
2. Any workspace can import from `packages/shared` with TypeScript type resolution
3. Next.js loads at localhost:3000 with shadcn/ui Button and Card rendering
4. Node and Python Dockerfiles build as non-root images
5. CLAUDE.md, CONTRIBUTING.md, .env.example exist and document architecture

</canonical_refs>

<deferred>
## Deferred Ideas

None raised during discussion.
</deferred>
