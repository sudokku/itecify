# Phase 8: Dashboard and Project Management - Context

**Gathered:** 2026-03-29
**Status:** Ready for planning

<domain>
## Phase Boundary

Authenticated users can create and manage projects from a dashboard and navigate to the editor, giving the application a complete entry-point flow. Delivers: dashboard page with project listing, project creation via modal dialog, project persistence in PostgreSQL via Prisma, navigation to `/editor/[id]`, share-via-link (URL is sufficient), and root page redirect.

**Not in scope:** Project deletion/settings, collaborator invite system, visit history tracking, active collaborator counts on cards, Express/Socket.io server (Dev 2), AI features (Dev 3).

</domain>

<decisions>
## Implementation Decisions

### Dashboard Layout & Project Cards
- Card grid layout — responsive grid of project cards (reuses existing Card component)
- Each card shows: project name, created date (relative time), owner avatar (GitHub profile picture from session)
- No active collaborator count — deferred (requires Hocuspocus awareness REST endpoint)
- Empty state: centered CTA card with icon, "Create your first project" message, and prominent create button

### Project Creation Flow
- Modal dialog triggered by "+ New Project" button (uses existing Dialog + Input components)
- Single field: project name only (matches Prisma model — ownerId auto-set from session)
- After creation: immediately redirect to `/editor/[newProjectId]` — get the user coding fast

### Share & Access Model
- URL-based sharing: any authenticated user with the `/editor/[id]` URL can join the room — no per-project access check (Hocuspocus already accepts any valid JWT)
- Copy link button in the editor header — copies current URL to clipboard with toast confirmation
- Dashboard shows only projects owned by the current user (ownerId = session user)

### Navigation & Header
- Dashboard header: iTECify logo/wordmark left-aligned, user avatar dropdown (with sign-out) right-aligned
- Editor back-navigation: iTECify logo/icon in the editor top-left links back to `/dashboard`
- Root page (`/`): redirect to `/dashboard` if authenticated, to `/login` if not — replaces the current landing page stub

### Claude's Discretion
- Exact card grid responsive breakpoints and gap spacing
- Date formatting library choice (relative time implementation)
- User avatar dropdown implementation (popover vs native dropdown)
- Loading states and skeleton patterns for dashboard
- Form validation UX details (empty name, duplicate name handling)
- Toast notification style for copy-link confirmation
- Card hover effects and transitions

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase 8 Requirements
- `.planning/REQUIREMENTS.md` — PROJ-01, PROJ-02, PROJ-03, PROJ-04, PROJ-05: exact acceptance criteria
- `.planning/ROADMAP.md` §Phase 8 — 3 success criteria that must all pass

### Project Architecture
- `.planning/PROJECT.md` — Two-port architecture, tech stack constraints, current milestone context
- `CLAUDE.md` — Port assignments, monorepo structure, dev commands

### Database Schema
- `apps/server/prisma/schema.prisma` — Project model (id, name, ownerId, createdAt) with User relation, Account/Session/VerificationToken models

### Upstream Phase Outputs
- `apps/web/src/app/(auth)/login/page.tsx` — Login page with GitHub OAuth, redirects to `/dashboard` (Phase 5 output)
- `apps/web/src/proxy.ts` — Route protection middleware covering `/dashboard` and `/editor/*` (Phase 5 output)
- `apps/web/src/auth.ts` + `apps/web/src/auth.config.ts` — Auth.js split config with JWT strategy, PrismaAdapter (Phase 5 output)
- `apps/web/src/app/editor/[id]/page.tsx` — Editor page with EditorLoader (Phase 7 output)
- `apps/web/src/app/editor/[id]/EditorLoader.tsx` — Client-side editor shell with Hocuspocus connection (Phase 7 output)
- `.planning/phases/05-auth-foundation-and-ws-token-bridge/05-CONTEXT.md` — Auth decisions: JWT strategy, dark mode, Zinc theme, shadcn/ui New York
- `.planning/phases/07-collaborative-editor-file-system-and-presence/07-CONTEXT.md` — Editor layout, presence bar, file tree decisions

### Existing Frontend Shell
- `apps/web/src/app/(dashboard)/layout.tsx` — Dashboard route group layout (currently passthrough)
- `apps/web/src/app/page.tsx` — Current root page stub (to be replaced with redirect)
- `apps/web/src/components/ui/button.tsx` — shadcn/ui Button
- `apps/web/src/components/ui/card.tsx` — shadcn/ui Card
- `apps/web/src/components/ui/dialog.tsx` — shadcn/ui Dialog
- `apps/web/src/components/ui/input.tsx` — shadcn/ui Input
- `apps/web/src/components/providers.tsx` — SessionProvider wrapper

### Next.js Version Notes
- `apps/web/AGENTS.md` — Breaking changes warning: read `node_modules/next/dist/docs/` before writing code

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- shadcn/ui Card, Button, Dialog, Input components: cover the entire dashboard UI needs
- `providers.tsx` (SessionProvider): session data available for user avatar, name, sign-out
- `auth.ts` with PrismaAdapter: provides `auth()` server-side session access for RSC pages
- Prisma Project model: already defined with owner relation — no migration needed for core fields
- Sonner toast library: already installed (Phase 7) for copy-link confirmation

### Established Patterns
- Dark mode only with Zinc/shadcn/ui New York variant (consistent across all phases)
- Next.js 15 App Router with route groups: `(auth)`, `(dashboard)`, `editor/[id]`
- Auth.js JWT strategy — `useSession()` client-side, `auth()` server-side
- Route protection via `proxy.ts` middleware — already covers `/dashboard` and `/editor/*`
- Server Actions for mutations (used in login page form action pattern)

### Integration Points
- `apps/web/src/app/(dashboard)/layout.tsx` — Add header with logo + user menu
- `apps/web/src/app/(dashboard)/` — Add `page.tsx` for project listing
- `apps/web/src/app/page.tsx` — Replace with redirect logic
- `apps/server/prisma/schema.prisma` — Project model ready, may need `prisma generate` / `prisma migrate`
- Editor header — Add logo/back-to-dashboard link and share/copy-link button
- Need API route or Server Action for project CRUD (create, list)

</code_context>

<specifics>
## Specific Ideas

No specific requirements — open to standard approaches. All decisions follow established dashboard patterns (Vercel, GitHub).

</specifics>

<deferred>
## Deferred Ideas

- Active collaborator count on project cards — needs Hocuspocus awareness REST endpoint
- Recently visited / shared projects section on dashboard — needs visit tracking table
- Project deletion / settings — future phase
- Explicit collaborator invite system with roles — future phase (v2 PERM-01, PERM-02)

</deferred>

---

*Phase: 08-dashboard-and-project-management*
*Context gathered: 2026-03-29*
