---
phase: 05-auth-foundation-and-ws-token-bridge
plan: 01
subsystem: auth
tags: [next-auth, auth-js, prisma, prisma-v7, postgresql, github-oauth, jwt, prisma-adapter]

# Dependency graph
requires: []
provides:
  - Auth.js v5 split config (auth.config.ts Edge-safe, auth.ts full)
  - PrismaClient singleton for Next.js hot reload safety
  - OAuth route handler at /api/auth/[...nextauth]
  - Prisma migration SQL for auth tables (Account, Session, User, VerificationToken, Project)
  - Prisma v7 config files (prisma.config.ts) for both apps/server and apps/web
affects: [05-02-proxy, 05-03-ws-token, login-page, middleware, session-access]

# Tech tracking
tech-stack:
  added:
    - next-auth@5.0.0-beta.30
    - "@auth/prisma-adapter@2.11.1"
    - jose@6.2.2
    - "@prisma/client@7.6.0"
    - "prisma@7.6.0 (devDependency in both apps)"
    - "@prisma/adapter-pg"
    - pg
  patterns:
    - Auth.js split config: auth.config.ts (no Prisma, Edge-safe) + auth.ts (full, Node.js only)
    - PrismaClient singleton via globalThis for Next.js dev hot reload
    - Prisma v7: datasource URL moves from schema.prisma to prisma.config.ts

key-files:
  created:
    - apps/web/src/auth.config.ts
    - apps/web/src/auth.ts
    - apps/web/src/lib/prisma.ts
    - apps/web/src/app/api/auth/[...nextauth]/route.ts
    - apps/server/prisma.config.ts
    - apps/web/prisma.config.ts
    - apps/server/prisma/migrations/20260328000000_add_auth_models/migration.sql
    - apps/server/prisma/migrations/migration_lock.toml
  modified:
    - apps/web/package.json
    - apps/server/package.json
    - apps/server/prisma/schema.prisma
    - apps/web/tsconfig.json
    - .gitignore

key-decisions:
  - "Prisma v7 breaking change: url removed from schema datasource block, moved to prisma.config.ts defineConfig({ datasource: { url } })"
  - "apps/web/tsconfig.json overrides declaration:false — Next.js apps are not libraries, avoids next-auth type inference portability errors"
  - "Migration created offline via prisma migrate diff --from-empty --to-schema (DB not available in dev environment without Docker)"
  - "Removed apps/server/prisma/migrations/ from .gitignore — migrations must be version-controlled per Prisma best practices"

patterns-established:
  - "Split auth pattern: auth.config.ts exports satisfies NextAuthConfig with providers only; auth.ts imports and spreads it with adapter + callbacks"
  - "Prisma config pattern: each app that uses Prisma has its own prisma.config.ts pointing to the shared schema in apps/server/prisma/"

requirements-completed: [AUTH-05, AUTH-06]

# Metrics
duration: 15min
completed: 2026-03-28
---

# Phase 05 Plan 01: Auth Foundation Summary

**Auth.js v5 split config with PrismaAdapter + JWT strategy, Prisma v7 migration for auth tables, OAuth route handler at /api/auth/[...nextauth]**

## Performance

- **Duration:** ~15 min
- **Started:** 2026-03-28T20:50:00Z
- **Completed:** 2026-03-28T21:05:51Z
- **Tasks:** 2
- **Files modified:** 13

## Accomplishments

- Auth.js v5 split config: auth.config.ts is Edge-safe (no Prisma imports), auth.ts has PrismaAdapter, JWT 30-day sessions, and user.id propagation into session
- Prisma v7 migration adapted: schema.prisma updated to remove datasource URL, prisma.config.ts created for both apps
- Migration SQL generated offline (no running DB required) for Account, Session, User, VerificationToken, Project tables
- OAuth route handler at /api/auth/[...nextauth] delegates GET and POST to Auth.js

## Task Commits

Each task was committed atomically:

1. **Task 1: Install auth dependencies and configure Prisma for web app** - `4115a7c` (feat)
2. **Task 2: Create Auth.js split config, Prisma singleton, and OAuth route handler** - `8e9d3c1` (feat)

## Files Created/Modified

- `apps/web/src/auth.config.ts` - Edge-safe GitHub OAuth config with custom login page, satisfies NextAuthConfig
- `apps/web/src/auth.ts` - Full NextAuth: PrismaAdapter, JWT strategy, 30-day maxAge, session.user.id from token.sub
- `apps/web/src/lib/prisma.ts` - PrismaClient singleton via globalThis, prevents multiple instances on hot reload
- `apps/web/src/app/api/auth/[...nextauth]/route.ts` - Exports GET and POST from Auth.js handlers
- `apps/server/prisma.config.ts` - Prisma v7 config: schema path + DATABASE_URL datasource
- `apps/web/prisma.config.ts` - Prisma v7 config for web app: points to apps/server/prisma/schema.prisma
- `apps/server/prisma/schema.prisma` - Removed url from datasource block (Prisma v7 breaking change)
- `apps/server/prisma/migrations/20260328000000_add_auth_models/migration.sql` - Auth table creation SQL
- `apps/server/prisma/migrations/migration_lock.toml` - Prisma migration lock for postgresql provider
- `apps/web/package.json` - Added next-auth, @auth/prisma-adapter, jose, @prisma/client; prisma schema config
- `apps/server/package.json` - Added prisma, @prisma/adapter-pg, pg
- `apps/web/tsconfig.json` - Added declaration:false, declarationMap:false (Next.js app override)
- `.gitignore` - Removed apps/server/prisma/migrations/ exclusion

## Decisions Made

- **Prisma v7 adaptation**: The installed Prisma v7.6.0 has a breaking change — `url` in the datasource block is no longer supported. Moved to `prisma.config.ts` using `defineConfig({ datasource: { url: env("DATABASE_URL") } })`. Both apps/server and apps/web get their own config files.
- **Offline migration**: Docker/PostgreSQL not available in the current dev environment. Used `prisma migrate diff --from-empty --to-schema` to generate the SQL offline, then committed the migration file. When DB is available, `prisma migrate deploy` will apply it.
- **TypeScript declaration fix**: next-auth beta's complex type inference hits TS2883 when `declaration: true` (from base tsconfig). Web app overrides this to `false` since Next.js apps are not type-declaration libraries.
- **Migrations gitignore fix**: The existing .gitignore excluded migrations — removed that entry since Prisma migrations must be version-controlled.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Prisma v7 datasource URL breaking change**
- **Found during:** Task 1 (database migration step)
- **Issue:** `prisma migrate dev` failed with P1012: "The datasource property url is no longer supported in schema files" — Prisma v7 requires URL in prisma.config.ts
- **Fix:** Created `prisma.config.ts` in both apps/server and apps/web using `defineConfig`, removed `url` from schema.prisma datasource block
- **Files modified:** apps/server/prisma/schema.prisma, apps/server/prisma.config.ts, apps/web/prisma.config.ts
- **Verification:** `npx prisma --version` loads config successfully, `prisma generate` completes
- **Committed in:** 4115a7c (Task 1 commit)

**2. [Rule 3 - Blocking] prisma not installed in apps/server**
- **Found during:** Task 1 (running migration)
- **Issue:** apps/server had no prisma in package.json; migration must run from the schema's app
- **Fix:** Installed prisma, @prisma/adapter-pg, pg in apps/server
- **Files modified:** apps/server/package.json, package-lock.json
- **Verification:** `npx prisma --version` works from apps/server
- **Committed in:** 4115a7c (Task 1 commit)

**3. [Rule 1 - Bug] Migrations excluded from git**
- **Found during:** Task 1 (checking git status after creating migration)
- **Issue:** .gitignore had `apps/server/prisma/migrations/` — migrations would never be committed, violates Prisma best practices
- **Fix:** Removed the entry from .gitignore
- **Files modified:** .gitignore
- **Verification:** `git status` shows migrations as untracked new files
- **Committed in:** 4115a7c (Task 1 commit)

**4. [Rule 3 - Blocking] next-auth TS2883 type portability errors**
- **Found during:** Task 2 (TypeScript verification)
- **Issue:** next-auth v5 beta's `NextAuth()` return type references internal types that can't be named in declaration files; base tsconfig has `declaration: true`
- **Fix:** Added `"declaration": false, "declarationMap": false` to apps/web/tsconfig.json — web app is not a library
- **Files modified:** apps/web/tsconfig.json
- **Verification:** `npx tsc --noEmit -p apps/web/tsconfig.json` exits with no errors
- **Committed in:** 8e9d3c1 (Task 2 commit)

---

**Total deviations:** 4 auto-fixed (3 blocking, 1 bug)
**Impact on plan:** All auto-fixes necessary — Prisma v7 is a breaking change that the plan was written for v6. No scope creep.

## Issues Encountered

- Docker not available in this environment, so `prisma migrate dev` (which applies the migration) could not run against a live database. The migration SQL file was generated offline using `prisma migrate diff --from-empty --to-schema`. When a PostgreSQL instance is available (via `docker compose up -d`), run `npx prisma migrate deploy` from apps/server to apply it.

## User Setup Required

To run auth against a live database:

1. Start PostgreSQL: `docker compose up -d` from the monorepo root
2. Copy .env.example to .env (already done) and fill in real GitHub OAuth credentials
3. Apply migration: `cd apps/server && DATABASE_URL=... npx prisma migrate deploy`
4. Generate client: `cd apps/web && DATABASE_URL=... npx prisma generate`

For GitHub OAuth app: create at https://github.com/settings/developers with callback `http://localhost:3000/api/auth/callback/github`.

## Next Phase Readiness

- Plan 05-02 (proxy/middleware) can now import `authConfig` from `apps/web/src/auth.config.ts` — Edge-safe
- Plan 05-02 can import `auth` from `apps/web/src/auth.ts` for server components
- Plan 05-03 (WS token bridge) can import `auth` to validate sessions before issuing tokens
- Login page (Plan 05-02) depends on `signIn`/`signOut` from auth.ts — both exported and typed

---
*Phase: 05-auth-foundation-and-ws-token-bridge*
*Completed: 2026-03-28*
