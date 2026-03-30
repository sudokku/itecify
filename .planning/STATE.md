---
gsd_state_version: 1.0
milestone: v1.0
milestone_name: milestone
status: verifying
stopped_at: Completed 18-02-PLAN.md
last_updated: "2026-03-30T04:50:25.290Z"
last_activity: 2026-03-30
progress:
  total_phases: 18
  completed_phases: 15
  total_plans: 33
  completed_plans: 33
  percent: 0
---

# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-03-29)

**Core value:** Real-time multi-user code collaboration with live, sandboxed execution — where an AI peer participates as a first-class collaborator, not just a sidebar tool.
**Current focus:** Phase 18 — frontend-ai-panel

## Current Position

Phase: 18 (frontend-ai-panel) — EXECUTING
Plan: 2 of 2
Status: Phase complete — ready for verification
Last activity: 2026-03-30

Progress: [          ] 0%

## Performance Metrics

**Velocity:**

- Total plans completed: 27 across both milestones
- Average duration: ~3 min/plan (Phase 1); variable per plan (Phases 5-14)
- Total execution time: multiple sessions

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| Phase 1 (v1.0) | 5 | ~15 min | ~3 min |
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
| Phase 09-sandbox-images-and-socket-contracts P01 | 1m 24s | 2 tasks | 3 files |
| Phase 09-sandbox-images-and-socket-contracts P02 | 51s | 2 tasks | 1 files |
| Phase 10 P02 | 111s | 2 tasks | 2 files |
| Phase 11-container-pool P01 | 2m 41s | 2 tasks | 4 files |
| Phase 11-container-pool P02 | 3m | 1 tasks | 1 files |
| Phase 12-express-and-socket-io-server P01 | 89s | 2 tasks | 3 files |
| Phase 13 P01 | 118s | 2 tasks | 3 files |
| Phase 13 P02 | 88s | 2 tasks | 3 files |
| Phase 14 P01 | 1min | 2 tasks | 2 files |

**Recent Trend:**

- Last 5 plans: Phases 12-14 (Dev 2 pipeline completion)
- Trend: Consistent sub-2min execution per plan

*Updated after each plan completion*
| Phase 16 P01 | 6min | 2 tasks | 6 files |
| Phase 17 P01 | 126s | 2 tasks | 5 files |
| Phase 17 P02 | 75s | 2 tasks | 3 files |
| Phase 18-frontend-ai-panel P01 | 2min | 2 tasks | 5 files |
| Phase 18-frontend-ai-panel P02 | 4min | 3 tasks | 5 files |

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
- [Phase 09]: language: 'node' | 'python' union enforced at compile time for sandbox:run — TypeScript catches unknown languages early
- [Phase 09]: files: Record<string, string> inline in sandbox:run — no named alias, consistent with Y.Map<Y.Text> string exposure pattern
- [Phase 09]: Sandbox images use unpinned global installs — freshness > reproducibility for dev sandboxes
- [Phase 09]: tar-stream@^2.2.0 override in npm overrides field — prevents dockerode transitive v3 resolution that breaks putArchive
- [Phase 09]: build:sandbox-images is inline sequential docker build in package.json — fails fast, no extra tooling
- [Phase 10]: pending-${Date.now()} used as pre-creation status ID for creating/error events before container ID available
- [Phase 10]: ReadonlyRootfs: false explicitly set in HostConfig — required for CodeExecutor.writeFiles() putArchive
- [Phase 10]: container.stop() errors silently ignored — remove({ force: true }) is the authoritative cleanup action
- [Phase 11-container-pool]: ContainerPool uses composition over inheritance — private SandboxManager instance
- [Phase 11-container-pool]: release() accepts language as second param — avoids async Docker inspect call
- [Phase 11-container-pool]: SANDBOX_POOL_SIZE=1 set at top of integration test file (before imports) to control pool size
- [Phase 12-express-and-socket-io-server]: io.to(room).emit() for all Socket.io broadcasts — sender must also receive terminal output (not socket.to)
- [Phase 12-express-and-socket-io-server]: startBashSession uses Tty:true with no demuxStream — TTY mode merges stdout+stderr
- [Phase 12-express-and-socket-io-server]: SessionEntry.version = Date.now() as stale-stream guard for concurrent sandbox:run replacement
- [Phase 13]: Async dynamic import of @xterm/xterm inside useEffect — belt-and-suspenders SSR guard even with use client
- [Phase 13]: sandbox:status listener consolidated to outer useEffect — avoids duplicate subscriptions from async terminal init effect
- [Phase 13]: Socket state initialized to null — RunButton and TerminalPanel only render when socket is non-null, preventing prop type violations before connection
- [Phase 13]: io() query param passes projectId for server-side room assignment
- [Phase 14]: PROJECT_ID = 'sandbox-test' hardcoded constant — no auth, no project lookup for test page
- [Phase 14]: No auth wrapper on /sandbox-test route — intentional for UAT without session setup
- [v1.2 roadmap]: Granularity coarse — 15 requirements compressed into 5 phases (15-19); research suggested 11 but coarse setting merges package install into contracts phase and collapses frontend hooks into UI phase
- [v1.2 roadmap]: AIPeer + PeerManager + Express AI Routes merged into Phase 17 — all three are server-side with no frontend dependency; coarse granularity supports the merge
- [v1.2 roadmap]: EditorShell integration deferred — Dev 1 owns EditorShell.tsx; Dev 3 delivers self-contained panel components only; wiring deferred to integration phase
- [v1.2 roadmap]: Phase 17 flagged for extra spec attention on PeerManager destroy-while-streaming edge cases — no open-source reference implementation exists
- [v1.2 roadmap]: Phase 18 (SuggestionPanel accept) flagged for spike on line-to-char-offset in live Y.Text — niche interaction with CRDT concurrent edits
- [Phase 16]: AnthropicProvider.generate() uses client.messages.stream() iterating content_block_delta/text_delta events for token streaming
- [Phase 16]: 429 and 529 are retryable:true in AIProviderError; all other InternalServerError codes are retryable:false
- [Phase 16]: GET /api/ai/status checks ANTHROPIC_API_KEY presence only (no live API ping) per D-12
- [Phase 17]: AIPeer.connect() uses onSynced callback to set awareness state — guarantees Y.Doc is fully synced before marking AI as present
- [Phase 17]: PeerManager.getOrCreate() stores Promise<AIPeer> immediately for dedup — concurrent callers share same promise
- [Phase 17]: awareness null guard applied in AIPeer.onSynced — HocuspocusProvider.awareness is Awareness | null per TypeScript types
- [Phase 17]: triggerSuggestion emits to io.to(projectId) room (bare projectId) — AI status room uses projectId directly per D-13
- [Phase 17]: createAIRouter factory receives io + peerManager — avoids module-scope singleton, enables test injection
- [Phase 17]: Service JWT uses SignJWT with sub=ai-service — matches Hocuspocus onAuthenticate pattern from Phase 6
- [Phase 18]: cancelStream() resets _destroyed=false after flush so AIPeer is reusable without Hocuspocus reconnect
- [Phase 18]: updateMessage added to useAIStore beyond D-12 spec: ChatSidebar needs incremental token updates from Y.Map observations
- [Phase 18]: No persist middleware in useAIStore: AI chat state is session-ephemeral per D-12
- [Phase 18]: vsDark does not exist in react-syntax-highlighter prism styles; correct name is vscDarkPlus
- [Phase 18]: AISuggestion.status union has no 'error' value; ChatSidebar stream observer checks only 'done' for completion
- [Phase 18]: socket and ydoc guard in EditorShell: AIPanelTabs only rendered when both non-null (Connecting... fallback)

### Pending Todos

- Post-merge integration testing: UAT-4 (infinite loop timeout) deferred — requires both Dev 1 and Dev 2 features on same branch
- Phase 17 planning: write explicit spec for PeerManager destroy-while-streaming and idle-room teardown edge cases before coding begins
- Phase 18 planning: spike on line-to-character-offset calculation in live Y.Text before implementing SuggestionPanel accept flow
- Before Phase 17 coding: confirm with Dev 1 that Hocuspocus room name is literally the projectId string (no prefix/suffix)
- Before Phase 17 coding: agree AI service account JWT sub claim convention and env var (AI_PEER_SECRET) with Dev 1

### Blockers/Concerns

- Phase 4 (future): openDirectConnection() behavior under concurrent AI + human writes is undocumented; a focused research spike is recommended before Phase 4 planning begins.
- Post-merge: MonacoBinding destroy + model.dispose() on rapid tab switching has documented edge cases — add two-user rapid tab-switch stress test as acceptance criterion when integrating Dev 1 and Dev 2 work.

## Session Continuity

Last session: 2026-03-30T04:50:25.287Z
Stopped at: Completed 18-02-PLAN.md
Resume file: None
