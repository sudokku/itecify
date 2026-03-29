---
gsd_state_version: 1.0
milestone: v1.1
milestone_name: Collaborative Editor Core
status: unknown
stopped_at: Completed 08-01-PLAN.md
last_updated: "2026-03-29T06:15:27.390Z"
progress:
  total_phases: 4
  completed_phases: 4
  total_plans: 11
  completed_plans: 11
---

# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-03-28)

**Core value:** Real-time multi-user code collaboration with live, sandboxed execution — where an AI peer participates as a first-class collaborator, not just a sidebar tool.
**Current focus:** Phase 08 — dashboard-and-project-management

## Current Position

Phase: 08 (dashboard-and-project-management) — EXECUTING
Plan: 1 of 2

## Performance Metrics

**Velocity:**

- Total plans completed: 5 (Phase 1)
- Average duration: ~3 min/plan
- Total execution time: ~15 min (Phase 1)

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| Phase 1 (v1.0) | 5 | ~15 min | ~3 min |

*Updated after each plan completion*
| Phase 05-auth-foundation-and-ws-token-bridge P01 | 15 | 2 tasks | 13 files |
| Phase 05-auth-foundation-and-ws-token-bridge P02 | 2 | 2 tasks | 5 files |
| Phase 05-auth-foundation-and-ws-token-bridge P03 | 5 | 1 task | 1 file |
| Phase 06 P01 | 2 | 2 tasks | 5 files |
| Phase 06-hocuspocus-server P02 | 1 | 1 tasks | 1 files |
| Phase 07-collaborative-editor-file-system-and-presence P01 | 10 | 2 tasks | 10 files |
| Phase 07 P03 | 4 | 3 tasks | 7 files |
| Phase 07 P04 | 2 | 1 tasks | 4 files |
| Phase 08 P02 | 1 | 1 tasks | 1 files |
| Phase 08-dashboard-and-project-management P01 | 3 | 2 tasks | 13 files |

## Accumulated Context

### Decisions

- [Phase 1]: npm workspaces only — no Turborepo; reduces onboarding friction
- [Phase 1]: Two-port split (3001 Hocuspocus / 3002 Socket.io) — binary-incompatible protocols
- [Phase 1]: Live-types pattern for @itecify/shared — no build step in scaffold phase
- [Phase 1]: moduleResolution: node for server tsconfig — CommonJS Node.js runtime requirement
- [Phase 1]: @db.Text on OAuth token fields — prevents PostgreSQL VARCHAR(255) truncation
- [v1.1 roadmap]: Auth.js split config mandatory from Phase 5 day one — retrofitting after RSC/middleware exists requires touching every file calling auth()
- [v1.1 roadmap]: WS token bridge (/api/auth/ws-token) is the sole coupling point between Next.js and Hocuspocus — both share only AUTH_SECRET
- [Phase 05]: Prisma v7 breaking change: datasource URL moved to prisma.config.ts defineConfig() — schema.prisma datasource block no longer accepts url field
- [Phase 05]: Auth.js split config mandatory: auth.config.ts (Edge-safe, no Prisma) + auth.ts (full, PrismaAdapter + JWT)
- [Phase 05]: Next.js apps override declaration:false in tsconfig — base tsconfig has declaration:true for packages, not apps
- [Phase 05 Plan 02]: proxy.ts exports named 'proxy' (not 'middleware') — Next.js 16 changed the convention for route protection
- [Phase 05 Plan 02]: Login error display inline on card (no dedicated /error page) — avoids extra route complexity
- [Phase 05 Plan 03]: Minimal JWT claims (sub + exp only) for WS token — Hocuspocus needs only user identity, no extra claims
- [Phase 05 Plan 03]: AUTH_SECRET is the sole shared secret between Next.js and Hocuspocus — no additional WS-specific secret needed
- [Phase 06]: Skip SQLite WAL mode: @hocuspocus/extension-sqlite@3.4.4 uses sqlite3 async driver, WAL non-trivial and unnecessary at 2-5 users
- [Phase 06]: tsconfig ignoreDeprecations:6.0 added to suppress TypeScript 6.x moduleResolution:node deprecation error in apps/server
- [Phase 06]: onUpgrade hook placed before onAuthenticate: transport layer rejects bare connections, protocol layer remains defense-in-depth
- [Phase 06]: throw undefined (not throw new Error) in onUpgrade: falsy suppresses Hocuspocus handleUpgrade without process-level uncaught exception
- [Phase 07]: Token-as-function for HocuspocusProvider: prevents stale JWT on reconnect — function called on each (re)connect cycle
- [Phase 07]: AI_PEER_COLOR_INDEX = 5 (Violet #8b5cf6) reserved in cursor palette — matches AI_PEER.COLOR constant in packages/shared
- [Phase 07]: Sonner Toaster placed inside Providers wrapper in root layout — ensures theme context available for toast customization
- [Phase 07 Plan 02]: switchingRef boolean guard in CollaborativeEditor prevents stale MonacoBinding from rapid tab switching (doubled chars / orphaned Y.Text listeners)
- [Phase 07 Plan 02]: Model cache survives tab close — fast re-open without Y.Text re-init; only view state cleared on close
- [Phase 07 Plan 02]: CSS.escape on user.name in EditorCursorStyles prevents XSS via awareness content injection
- [Phase 07 Plan 02]: itecify-dark Monaco theme: bg #09090b, gutter #0f0f12, lineHighlight #18181b, selection #6366f140, cursor #e4e4e7
- [Phase 07]: Flat nodes array rebuilt to tree on every Y.Array.observe — avoids stale nested state; cost negligible at <1000 files
- [Phase 07]: hashCode(email) for stable user color — deterministic per user, avoids color flicker on reconnect
- [Phase 07]: deleteFile returns { deletedPaths } so EditorShell can call closeTabByPath for each deleted file path
- [Phase 07]: duplicateFile restricted to file nodes only — directory duplication not needed for UI-06
- [Phase 07]: Copy name pattern 'basename (copy).ext' matching common IDE conventions for duplicate files
- [Phase 08-02]: buttonVariants + cn used to style Next.js Link as ghost/icon button — base-ui Button has no asChild prop unlike shadcn Slot pattern
- [Phase 08]: DashboardHeader split into Server parent + client UserMenu island — signOut server action co-located, DropdownMenu client hooks isolated
- [Phase 08]: NewProjectDialog uses router.push (not redirect()) — redirect() cannot be called from client components after Server Action resolves

### Pending Todos

None yet.

### Blockers/Concerns

- Phase 6: SQLite WAL mode enablement via Hocuspocus onListen hook is not officially documented — validate correct hook against Hocuspocus v3 source before implementation.
- Phase 7: MonacoBinding destroy + model.dispose() on rapid tab switching has documented edge cases — add two-user rapid tab-switch stress test as Phase 7 acceptance criterion.

## Session Continuity

Last session: 2026-03-29T06:12:16.478Z
Stopped at: Completed 08-01-PLAN.md
Resume file: None
