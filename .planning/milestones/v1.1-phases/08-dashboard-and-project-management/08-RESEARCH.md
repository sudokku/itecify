# Phase 8: Dashboard and Project Management - Research

**Researched:** 2026-03-29
**Domain:** Next.js 16 App Router, Server Actions, Prisma 7, shadcn/ui
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Dashboard Layout & Project Cards**
- Card grid layout — responsive grid of project cards (reuses existing Card component)
- Each card shows: project name, created date (relative time), owner avatar (GitHub profile picture from session)
- No active collaborator count — deferred (requires Hocuspocus awareness REST endpoint)
- Empty state: centered CTA card with icon, "Create your first project" message, and prominent create button

**Project Creation Flow**
- Modal dialog triggered by "+ New Project" button (uses existing Dialog + Input components)
- Single field: project name only (matches Prisma model — ownerId auto-set from session)
- After creation: immediately redirect to `/editor/[newProjectId]` — get the user coding fast

**Share & Access Model**
- URL-based sharing: any authenticated user with the `/editor/[id]` URL can join the room — no per-project access check (Hocuspocus already accepts any valid JWT)
- Copy link button in the editor header — copies current URL to clipboard with toast confirmation
- Dashboard shows only projects owned by the current user (ownerId = session user)

**Navigation & Header**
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

### Deferred Ideas (OUT OF SCOPE)
- Active collaborator count on project cards — needs Hocuspocus awareness REST endpoint
- Recently visited / shared projects section on dashboard — needs visit tracking table
- Project deletion / settings — future phase
- Explicit collaborator invite system with roles — future phase (v2 PERM-01, PERM-02)
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| PROJ-01 | User can create a new coding project with a name | Server Action pattern verified; `prisma.project.create` with `auth()` session; redirect to `/editor/[id]` after creation |
| PROJ-02 | User can view a dashboard listing their projects | RSC page using `auth()` + `prisma.project.findMany({ where: { ownerId } })`; responsive card grid |
| PROJ-03 | Project data (owner, name, created date) is persisted in PostgreSQL via Prisma | Project table fully migrated in `20260328000000_add_auth_models`; no new migration needed |
| PROJ-04 | User can open a project and navigate to the editor view at `/editor/[id]` | Next.js `<Link href="/editor/[id]">` on card; existing EditorLoader already accepts `projectId` |
| PROJ-05 | User can share a project session via a link (URL contains project ID) | `navigator.clipboard.writeText(window.location.href)` + `toast.success` in EditorShell header |
</phase_requirements>

---

## Summary

Phase 8 is a pure frontend/data-layer phase. All infrastructure (auth, Prisma schema, migrations, route protection, editor) is already in place from Phases 5–7. The work is: build the dashboard page RSC, add the creation flow as a Server Action, wire the root page redirect, and add two minor editor header modifications (back-to-dashboard link, copy-link button).

The Project table is already fully migrated in PostgreSQL. No `prisma migrate` is needed — only `prisma generate` may be needed if the Prisma client is stale. The `prisma` key in `apps/web/package.json` already points to `../server/prisma/schema.prisma`, so the web app's Prisma client has the Project model available.

The UI-SPEC (approved and committed) fully specifies the component inventory, layout contract, copy, accessibility requirements, and interaction states. Research validates that all decisions in the UI-SPEC are directly implementable using existing patterns established in Phases 5–7 with no new external dependencies beyond a few additional shadcn/ui components (DropdownMenu, Avatar, Skeleton, Label, Separator).

**Primary recommendation:** Implement the dashboard as a React Server Component that fetches projects at render time using `auth()` + Prisma. Use a 'use client' `NewProjectDialog` component that calls a Server Action for creation, then redirects client-side to the editor using `useRouter().push()`.

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| next | 16.2.1 | App Router, Server Components, Server Actions | Already installed; project target runtime |
| next-auth | 5.0.0-beta.30 | `auth()` for server-side session | Already installed; Phase 5 established pattern |
| @prisma/client | 7.6.0 | Database access for Project CRUD | Already installed; Project model already migrated |
| sonner | 2.0.7 | Toast for copy-link confirmation | Already installed (Phase 7); Toaster in root layout |
| lucide-react | 1.7.0 | Icons (Home, Link, FolderPlus, ChevronDown) | Already installed; project icon library |

### Supporting (shadcn/ui — need to add via `npx shadcn add`)
| Component | Purpose | When to Use |
|-----------|---------|-------------|
| DropdownMenu | User avatar dropdown with sign-out | Dashboard header right side |
| Avatar | User GitHub profile picture display | Header dropdown trigger + project cards |
| Skeleton | Loading state while fetching project list | 6-card skeleton grid during data fetch |
| Label | Accessible label for project name input | Inside NewProjectDialog form |
| Separator | Visual separator in avatar dropdown | Between user name and Sign out item |

**Existing components (no install needed):** Button, Card (CardHeader, CardContent, CardTitle, CardDescription), Dialog (DialogContent, DialogHeader, DialogTitle, DialogFooter), Input

**Installation:**
```bash
cd apps/web && npx shadcn add dropdown-menu avatar skeleton label separator
```

---

## Architecture Patterns

### Recommended Project Structure

New files to create:

```
apps/web/src/
├── app/
│   ├── page.tsx                              # MODIFY: replace stub with auth-conditional redirect
│   ├── (dashboard)/
│   │   ├── layout.tsx                        # MODIFY: add DashboardHeader
│   │   └── dashboard/
│   │       └── page.tsx                      # CREATE: RSC project listing
│   └── actions/
│       └── projects.ts                       # CREATE: createProject Server Action
├── components/
│   ├── dashboard/
│   │   ├── ProjectCard.tsx                   # CREATE: single project card
│   │   ├── ProjectGrid.tsx                   # CREATE: grid + empty state
│   │   └── NewProjectDialog.tsx              # CREATE: 'use client' dialog + form
│   └── layout/
│       └── DashboardHeader.tsx               # CREATE: logo + avatar dropdown
```

Note: `actions/projects.ts` lives under `app/` or at `src/lib/actions/` — either is valid. Co-locating under `app/actions/` is the Next.js convention for app-level Server Actions.

### Pattern 1: RSC Dashboard Page with Streaming

**What:** Dashboard page fetches projects in an async Server Component. Use `<Suspense>` to stream the skeleton while data loads.

**When to use:** Any data-fetching page in the App Router. Avoids client-side loading states.

```typescript
// Source: Next.js 16 official docs — mutating-data.md + server-and-client-components.md
// apps/web/src/app/(dashboard)/dashboard/page.tsx

import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'
import { ProjectGrid } from '@/components/dashboard/ProjectGrid'
import { ProjectGridSkeleton } from '@/components/dashboard/ProjectGrid'

export default async function DashboardPage() {
  const session = await auth()
  if (!session?.user?.id) redirect('/login')

  const projects = await prisma.project.findMany({
    where: { ownerId: session.user.id },
    orderBy: { createdAt: 'desc' },
  })

  return (
    <main className="px-6 lg:px-12 py-8">
      <Suspense fallback={<ProjectGridSkeleton />}>
        <ProjectGrid projects={projects} />
      </Suspense>
    </main>
  )
}
```

### Pattern 2: Server Action for Project Creation

**What:** Server Action in a separate `'use server'` file called from a client dialog component. The action creates the project and returns the new project ID; the client component then navigates to `/editor/[id]`.

**When to use:** Any form mutation that must touch the database. Keeps Prisma off the client bundle.

```typescript
// Source: Next.js 16 official docs — mutating-data.md
// apps/web/src/app/actions/projects.ts
'use server'

import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { revalidatePath } from 'next/cache'

export async function createProject(name: string): Promise<{ id: string }> {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const trimmed = name.trim()
  if (!trimmed) throw new Error('Project name is required')
  if (trimmed.length > 100) throw new Error('Project name too long')

  const project = await prisma.project.create({
    data: { name: trimmed, ownerId: session.user.id },
  })

  revalidatePath('/dashboard')
  return { id: project.id }
}
```

The client component calls this and uses `router.push()`:

```typescript
// Source: Next.js 16 official docs — use-router.md
// Pattern: call Server Action from event handler, navigate on success

'use client'
import { useRouter } from 'next/navigation'
import { createProject } from '@/app/actions/projects'

// Inside the dialog submit handler:
const router = useRouter()
const { id } = await createProject(name)
router.push(`/editor/${id}`)
```

**Critical constraint:** `redirect()` from `next/navigation` cannot be called inside a Server Action that was invoked from an event handler in a Client Component — use `router.push()` on the client side instead. `redirect()` works when called from a Server Action invoked via form `action` attribute, but the dialog pattern calls the action programmatically, so client-side navigation is correct.

### Pattern 3: Root Page Auth-Conditional Redirect

**What:** Replace the current landing page stub with a Server Component that checks session and redirects.

**When to use:** Root `/` route that must funnel authenticated users to dashboard and unauthenticated to login.

```typescript
// Source: Next.js 16 official docs — redirect.md
// apps/web/src/app/page.tsx

import { auth } from '@/auth'
import { redirect } from 'next/navigation'

export default async function RootPage() {
  const session = await auth()
  redirect(session ? '/dashboard' : '/login')
}
```

Note: The proxy.ts already protects `/dashboard` and `/editor/*`. The root `/` is NOT currently protected by the proxy matcher — this redirect handles that case explicitly in the RSC.

### Pattern 4: Copy Link Button in EditorShell

**What:** Add a ghost button to the existing editor top bar that copies `window.location.href` to clipboard and fires a sonner toast.

**When to use:** Client-side clipboard API access — must be a client component action.

```typescript
// Pattern: navigator.clipboard is client-only
// EditorShell.tsx (existing 'use client' component — no directive change needed)

import { Link } from 'lucide-react'
import { toast } from 'sonner'

// In the right side of the top bar:
<Button
  variant="ghost"
  size="sm"
  aria-label="Copy editor link"
  onClick={() => {
    navigator.clipboard.writeText(window.location.href)
    toast.success('Link copied')
  }}
>
  <Link className="h-4 w-4" />
</Button>
```

### Anti-Patterns to Avoid

- **Calling `redirect()` inside a programmatic Server Action invocation from a Client Component event handler:** `redirect()` throws a `NEXT_REDIRECT` error; when called inside a Server Action invoked via an event handler (not a form action attribute), this error is NOT caught by the framework's form submission machinery and surfaces as an unhandled exception. Use `router.push()` on the client after the action returns the new ID.
- **Fetching projects in a Client Component with `useEffect`:** The dashboard page is a Server Component; fetch at render time. No client-side data fetching needed for the initial list.
- **Importing Prisma in a Client Component:** Prisma is server-only. All Prisma calls must be in Server Components or Server Actions (files with `'use server'`).
- **Using `session.user.id` without the `session` callback:** Auth.js JWT strategy does not automatically include `id` in the client-accessible session object. The `session` callback in `auth.ts` maps `token.sub` to `session.user.id` — this is already in place from Phase 5 and is the correct pattern.
- **Calling `revalidatePath` in Client Components or Proxy:** Only valid server-side. Already handled since the Server Action is server-only.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Relative time formatting | Custom `formatRelativeTime` function | `Intl.RelativeTimeFormat` (browser built-in) | Handles all locales, edge cases (just now, yesterday, etc.) — no npm install |
| Dropdown menu with keyboard nav | Custom popover + focus management | shadcn/ui DropdownMenu (Radix UI) | Radix handles WAI-ARIA, keyboard nav, focus trap, portal |
| User avatar with fallback | Custom img with onerror | shadcn/ui Avatar (AvatarImage + AvatarFallback) | Handles missing image, initials fallback, loading state |
| Loading skeletons | Custom CSS shimmer | shadcn/ui Skeleton | Matches design system, no extra CSS |
| Modal focus trap | Custom focus management | shadcn/ui Dialog (Radix UI) | autoFocus on input, Escape close, focus return — all automatic |

**Key insight:** Every discrete UI problem in this phase has a Radix/shadcn/ui solution already aligned with the project design system. Hand-rolling any of these would produce an inconsistent result that diverges from the New York/Zinc preset already in use.

---

## Common Pitfalls

### Pitfall 1: `session.user.id` Undefined in Dashboard RSC

**What goes wrong:** `auth()` returns a session, but `session.user.id` is `undefined`, causing `prisma.project.findMany` to return no results or throw.

**Why it happens:** Auth.js JWT sessions don't include `id` by default — it must be set via the `session` callback. This IS set in `apps/web/src/auth.ts` (`session.user.id = token.sub`), but if a developer copies auth.ts without the callback, or if they use the auth.config.ts (Edge-safe, no callbacks) version instead of the full auth.ts, the id will be missing.

**How to avoid:** Always call `auth()` from `@/auth` (the full version), not `@/auth.config`. Always null-check `session?.user?.id` and redirect if missing.

**Warning signs:** `prisma.project.findMany` returns 0 results even though the user has projects in the DB.

### Pitfall 2: Prisma Client Not Regenerated After Schema Access

**What goes wrong:** TypeScript error `Property 'project' does not exist on type PrismaClient` in the web app's Server Actions or RSC pages.

**Why it happens:** The web app's Prisma client is generated from `apps/server/prisma/schema.prisma` (configured in `apps/web/package.json` `"prisma"` key). If `prisma generate` hasn't been run recently (or was only run in `apps/server/`), the web app's generated client may not include the Project model typings.

**How to avoid:** Run `cd apps/web && npx prisma generate` (or root-level `npm run dev` which should trigger it) before writing Server Actions that use `prisma.project.*`. The migration itself was applied in Phase 5 via `apps/server` — this is a client generation issue, not a migration issue.

**Warning signs:** TypeScript errors on `prisma.project` in the web app but not the server app.

### Pitfall 3: `redirect()` Called Inside `try/catch` in Server Action

**What goes wrong:** The `redirect()` function works by throwing a special `NEXT_REDIRECT` error internally. If it is wrapped in a `try/catch`, the catch block swallows the redirect and the navigation never happens.

**Why it happens:** Natural instinct to wrap database operations in try/catch, then call redirect inside.

**How to avoid:** Call `redirect()` OUTSIDE any try/catch block. Pattern:

```typescript
'use server'
let projectId: string
try {
  const project = await prisma.project.create(...)
  projectId = project.id
} catch (e) {
  return { error: 'Failed to create project' }
}
revalidatePath('/dashboard')
// redirect() is outside try/catch — safe
// BUT: for dialog-invoked actions, return the ID and navigate client-side
return { id: projectId }
```

For the dialog pattern (programmatic call from Client Component), return the ID and use `router.push()` — don't call `redirect()` at all in the action.

**Warning signs:** Create button click does nothing, no navigation occurs, no error shown.

### Pitfall 4: Missing `'use client'` on Dialog Component

**What goes wrong:** `NewProjectDialog` needs `useState` (open state, form value, loading state) and event handlers — these are Client Component features. If the `'use client'` directive is omitted, Next.js throws a build/runtime error about using hooks in a Server Component.

**Why it happens:** The dialog is used inside a Server Component page. It's easy to forget to add the directive.

**How to avoid:** Any component using `useState`, `useRouter`, `useRef`, or event handlers (`onClick`, `onSubmit`) MUST have `'use client'` at the top.

### Pitfall 5: `window.location.href` Used in SSR Context

**What goes wrong:** If the copy-link button or any code accessing `window` is in a component that can be server-rendered, `window is not defined` error at build/runtime.

**Why it happens:** `EditorShell` is already `'use client'` and loaded via `dynamic(..., { ssr: false })`, so this is NOT a risk in the editor. It would only become a risk if someone attempts to move the copy-link logic into a Server Component.

**How to avoid:** Copy-link button stays inside `EditorShell` (client-only, SSR disabled). No action needed beyond keeping it in the right component.

---

## Code Examples

Verified patterns from project codebase and official Next.js 16 docs:

### Server Action in Separate File (verified pattern)

```typescript
// Source: Next.js 16 official docs — mutating-data.md
// apps/web/src/app/actions/projects.ts
'use server'

import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { revalidatePath } from 'next/cache'

export async function createProject(
  name: string
): Promise<{ id: string } | { error: string }> {
  const session = await auth()
  if (!session?.user?.id) return { error: 'Unauthorized' }

  const trimmed = name.trim()
  if (!trimmed) return { error: 'Project name is required' }
  if (trimmed.length > 100) return { error: 'Project name too long' }

  try {
    const project = await prisma.project.create({
      data: { name: trimmed, ownerId: session.user.id },
    })
    revalidatePath('/dashboard')
    return { id: project.id }
  } catch {
    return { error: 'Failed to create project. Please try again.' }
  }
}
```

### Project Listing in RSC

```typescript
// Source: Next.js 16 — server-and-client-components.md; auth.ts Phase 5 pattern
// apps/web/src/app/(dashboard)/dashboard/page.tsx
import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { redirect } from 'next/navigation'

export default async function DashboardPage() {
  const session = await auth()
  if (!session?.user?.id) redirect('/login')

  const projects = await prisma.project.findMany({
    where: { ownerId: session.user.id },
    orderBy: { createdAt: 'desc' },
  })

  return <ProjectGrid projects={projects} user={session.user} />
}
```

### Root Page Auth Redirect

```typescript
// Source: Next.js 16 — redirect.md; proxy.ts Phase 5 pattern
// apps/web/src/app/page.tsx
import { auth } from '@/auth'
import { redirect } from 'next/navigation'

export default async function RootPage() {
  const session = await auth()
  redirect(session ? '/dashboard' : '/login')
}
```

### Relative Time with `Intl.RelativeTimeFormat`

```typescript
// Source: MDN Web Docs (Intl.RelativeTimeFormat — browser built-in, no npm)
// No library needed for this phase's requirements

function formatRelativeTime(date: Date): string {
  const now = Date.now()
  const diff = date.getTime() - now
  const seconds = Math.round(diff / 1000)
  const minutes = Math.round(seconds / 60)
  const hours = Math.round(minutes / 60)
  const days = Math.round(hours / 24)
  const months = Math.round(days / 30)
  const years = Math.round(months / 12)

  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })

  if (Math.abs(seconds) < 60) return rtf.format(seconds, 'second')
  if (Math.abs(minutes) < 60) return rtf.format(minutes, 'minute')
  if (Math.abs(hours) < 24) return rtf.format(hours, 'hour')
  if (Math.abs(days) < 30) return rtf.format(days, 'day')
  if (Math.abs(months) < 12) return rtf.format(months, 'month')
  return rtf.format(years, 'year')
}
```

### signOut Server Action (for avatar dropdown)

```typescript
// Source: auth.ts Phase 5 — signOut exported from NextAuth
// apps/web/src/components/layout/DashboardHeader.tsx (sign-out form action)

import { signOut } from '@/auth'

// Inside the DropdownMenuItem:
<form action={async () => {
  'use server'
  await signOut({ redirectTo: '/login' })
}}>
  <button type="submit">Sign out</button>
</form>
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `middleware.ts` + `export function middleware()` | `proxy.ts` + `export function proxy()` | Next.js 16.0.0 | Project already uses proxy.ts — no change needed |
| `redirect()` in Server Actions calls `router.push` on client | Both patterns valid; for programmatic calls from event handlers, `router.push` is required | Next.js 13+ | Must use client-side navigation after programmatic Server Action calls from dialogs |
| `prisma.config.ts` datasource URL | `PrismaPg` adapter in `prisma.ts` (Phase 5 decision) | Prisma 7 | Already implemented correctly — no change needed |
| `middleware` file convention | `proxy` file convention | Next.js 16 | Already migrated in Phase 5 |

**Deprecated/outdated in this project:**
- `middleware.ts` / `export function middleware()`: Replaced by `proxy.ts` / `export function proxy()` as of Next.js 16. Already correct in this codebase.
- `next/router` (Pages Router): Project uses `next/navigation` throughout. No action.

---

## Open Questions

1. **Prisma client freshness in `apps/web`**
   - What we know: The Project model was added in the Phase 5 migration and the schema points are configured. The web app's `lib/prisma.ts` already uses `PrismaPg` adapter correctly.
   - What's unclear: Whether `prisma generate` was run for the web app's client after the migration was applied in `apps/server`.
   - Recommendation: Add `cd apps/web && npx prisma generate` as the first Wave 0 task. This is a zero-risk idempotent operation.

2. **`date-fns` vs `Intl.RelativeTimeFormat` for relative time display**
   - What we know: Both work. `Intl.RelativeTimeFormat` is a browser built-in (no install). `date-fns` is not yet installed in the project.
   - What's unclear: Whether the team prefers `date-fns` for consistency with potential future date formatting needs.
   - Recommendation: Use `Intl.RelativeTimeFormat` — no npm install, sufficient for project card metadata display. If `date-fns` is needed later, it can be added then.

---

## Integration Points (Key Facts for Planner)

| Touch Point | File | Change |
|-------------|------|--------|
| Root redirect | `apps/web/src/app/page.tsx` | Replace stub with `auth()` + `redirect()` |
| Dashboard layout | `apps/web/src/app/(dashboard)/layout.tsx` | Add `DashboardHeader` component |
| Dashboard page | `apps/web/src/app/(dashboard)/dashboard/page.tsx` | CREATE — RSC project listing |
| Server Action | `apps/web/src/app/actions/projects.ts` | CREATE — `createProject` |
| Editor top bar | `apps/web/src/components/editor/EditorShell.tsx` | Add home button (left) + copy-link button (right) |
| shadcn components | `apps/web/src/components/ui/` | Add: DropdownMenu, Avatar, Skeleton, Label, Separator |

**No new migrations required.** The Project table is fully migrated as part of `20260328000000_add_auth_models`.

**No new API routes required.** All mutations via Server Actions; all reads via RSC.

**No changes to proxy.ts or auth.ts required.** Route protection already covers `/dashboard` and `/editor/*`.

---

## Sources

### Primary (HIGH confidence)
- Next.js 16 official docs at `node_modules/next/dist/docs/` — redirect.md, mutating-data.md, use-router.md, proxy.md, forms.md
- `apps/server/prisma/schema.prisma` — Project model definition
- `apps/server/prisma/migrations/20260328000000_add_auth_models/migration.sql` — confirms Project table already migrated
- `apps/web/src/auth.ts` — confirms `session.user.id` is set via JWT callback
- `apps/web/src/proxy.ts` — confirms `/dashboard` and `/editor/*` already protected
- `apps/web/src/lib/prisma.ts` — confirms PrismaPg adapter pattern
- `apps/web/src/components/editor/EditorShell.tsx` — exact insertion points for editor header changes

### Secondary (MEDIUM confidence)
- `08-UI-SPEC.md` — approved UI contract (component inventory, layout, copy, interactions)
- `08-CONTEXT.md` — locked decisions and architecture constraints

### Tertiary (LOW confidence)
- None — all critical claims verified against official Next.js docs or project source

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all packages already installed; only shadcn additions needed
- Architecture: HIGH — patterns verified against Next.js 16 official docs in node_modules
- Pitfalls: HIGH — derived from actual project code (existing auth.ts, proxy.ts patterns) and Next.js docs
- Database: HIGH — migration SQL confirmed Project table exists with correct columns

**Research date:** 2026-03-29
**Valid until:** 2026-04-28 (stable domain — Next.js minor releases do not break App Router patterns)
