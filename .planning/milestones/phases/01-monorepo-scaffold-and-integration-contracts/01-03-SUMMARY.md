---
phase: 01-monorepo-scaffold-and-integration-contracts
plan: "03"
subsystem: server
tags: [hocuspocus, express, prisma, docker, postgresql, nextauth]

requires:
  - 01-01 (npm workspaces root, tsconfig.base.json)
provides:
  - apps/server workspace with package.json and dev scripts
  - Thin Hocuspocus stub on port 3001
  - Thin Express stub on port 3002
  - Prisma schema with Auth.js v5 models (Account, Session, User, VerificationToken) + Project model
  - Test HTML stubs for sandbox and AI Socket.io events
  - Node.js sandbox Docker image (node:22-slim, non-root)
  - Python sandbox Docker image (python:3.12-slim, non-root)
affects:
  - Phase 2 (Prisma migrate will use this schema)
  - Phase 3 (sandbox Dockerfiles will be extended)
  - Root dev script (invokes dev:hocuspocus and dev:express)

tech-stack:
  added:
    - typescript ^6.0.2 (server devDep)
    - "@types/node ^25.5.0" (server devDep)
    - node:22-slim (Docker base image)
    - python:3.12-slim (Docker base image)
  patterns:
    - Thin server stubs (real implementations added in Phase 2/3/4)
    - moduleResolution: node override for server tsconfig (overrides base "bundler")
    - Non-root Docker users (built-in 'node' user for Node image, useradd 'appuser' for Python image)
    - @db.Text on OAuth token fields to prevent VARCHAR(255) truncation

key-files:
  created:
    - apps/server/package.json
    - apps/server/tsconfig.json
    - apps/server/src/hocuspocus.ts
    - apps/server/src/express.ts
    - apps/server/prisma/schema.prisma
    - apps/server/test/sandbox-test.html
    - apps/server/test/ai-test.html
    - packages/sandbox-images/node/Dockerfile
    - packages/sandbox-images/python/Dockerfile
  modified: []

key-decisions:
  - "moduleResolution: node for server tsconfig — CommonJS Node.js runtime requires node resolution (not bundler)"
  - "@db.Text on refresh_token, access_token, id_token — prevents OAuth token truncation on PostgreSQL VARCHAR(255)"
  - "Thin stubs only — no real Hocuspocus or Express.io wiring until Phase 2/3"
  - "Non-root Docker users — security best practice for sandbox execution"

requirements-completed: [SRV-03, SRV-04, IMG-01, IMG-02]

duration: 3min
completed: 2026-03-28
---

# Phase 01 Plan 03: Server Workspace Stubs and Sandbox Docker Images Summary

**apps/server workspace with Hocuspocus (3001) and Express (3002) thin stubs, PostgreSQL Prisma schema with Auth.js v5 models and Project model, test HTML stubs, and non-root Node.js and Python Docker sandbox images**

## Performance

- **Duration:** 3 min
- **Started:** 2026-03-28T16:14:12Z
- **Completed:** 2026-03-28T16:17:00Z
- **Tasks:** 2
- **Files modified:** 9

## Accomplishments

- Created apps/server/package.json with `@itecify/server` name, `dev:hocuspocus` and `dev:express` scripts using `tsx watch`, and `@itecify/shared` dependency
- Created apps/server/tsconfig.json extending tsconfig.base.json with `moduleResolution: "node"` override (required for CommonJS Node.js server runtime — base uses "bundler" which is Next.js-specific)
- Created thin Hocuspocus stub on port 3001 using Node.js `createServer()` — no actual Hocuspocus wiring until Phase 2
- Created thin Express stub on port 3002 using Node.js `createServer()` — no actual Express or Socket.io wiring until Phase 2
- Created complete Prisma schema with all 5 Auth.js v5 required models: Account, Session, User, VerificationToken, plus Project model with owner relation
- Applied `@db.Text` on OAuth token fields (refresh_token, access_token, id_token) to prevent PostgreSQL VARCHAR(255) truncation
- Created test HTML stubs for Phase 3 (sandbox Socket.io) and Phase 4 (AI Socket.io) testing
- Created packages/sandbox-images/node/Dockerfile using node:22-slim, runs as built-in non-root `node` user (uid 1000)
- Created packages/sandbox-images/python/Dockerfile using python:3.12-slim, creates and runs as non-root `appuser` (uid 1000)

## Task Commits

Each task was committed atomically:

1. **Task 1: Create apps/server workspace with stubs, Prisma schema, and test files** - `f372882` (feat)
2. **Task 2: Create Docker sandbox images** - `80723be` (feat)

**Plan metadata:** (docs commit — see below)

## Files Created/Modified

- `apps/server/package.json` - Workspace package with dev:hocuspocus and dev:express scripts
- `apps/server/tsconfig.json` - Extends base config, overrides moduleResolution to "node"
- `apps/server/src/hocuspocus.ts` - Thin HTTP server stub on port 3001
- `apps/server/src/express.ts` - Thin HTTP server stub on port 3002
- `apps/server/prisma/schema.prisma` - PostgreSQL schema with Auth.js v5 models + Project model
- `apps/server/test/sandbox-test.html` - Sandbox Socket.io test stub (Phase 3)
- `apps/server/test/ai-test.html` - AI Socket.io test stub (Phase 4)
- `packages/sandbox-images/node/Dockerfile` - node:22-slim, non-root USER node
- `packages/sandbox-images/python/Dockerfile` - python:3.12-slim, non-root USER appuser

## Decisions Made

- `moduleResolution: "node"` for server tsconfig — the Node.js CommonJS runtime cannot use the bundler-specific resolution that Next.js uses; overriding at the workspace level is the correct approach per project Research Pitfall 3
- `@db.Text` annotations on OAuth token fields — PostgreSQL defaults String fields to VARCHAR(255) which can truncate long OAuth tokens; `@db.Text` uses TEXT type with no length limit

## Deviations from Plan

None - plan executed exactly as written.

## Known Stubs

The following intentional stubs exist per Phase 1 scope constraints (skeleton only):

- `apps/server/src/hocuspocus.ts` — bare `createServer()`, no Hocuspocus npm package or document handler. Phase 2 will add `@hocuspocus/server` and SQLite persistence.
- `apps/server/src/express.ts` — bare `createServer()`, no Express app or Socket.io. Phase 2 will add Express routes and Socket.io event handlers.
- `apps/server/test/sandbox-test.html` — stub comment, no actual Socket.io client. Phase 3 will wire terminal:input/output events.
- `apps/server/test/ai-test.html` — stub comment, no actual Socket.io client. Phase 4 will wire ai:suggest/ai:status events.

These stubs are intentional per PROJECT.md constraint: "Application logic / route handler implementations in Phase 1 scaffold — skeleton only."

## Self-Check: PASSED

- FOUND: apps/server/package.json
- FOUND: apps/server/tsconfig.json
- FOUND: apps/server/src/hocuspocus.ts
- FOUND: apps/server/src/express.ts
- FOUND: apps/server/prisma/schema.prisma
- FOUND: apps/server/test/sandbox-test.html
- FOUND: apps/server/test/ai-test.html
- FOUND: packages/sandbox-images/node/Dockerfile
- FOUND: packages/sandbox-images/python/Dockerfile
- FOUND commit: f372882 (Task 1)
- FOUND commit: 80723be (Task 2)

---
*Phase: 01-monorepo-scaffold-and-integration-contracts*
*Completed: 2026-03-28*
