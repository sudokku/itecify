---
phase: 05-auth-foundation-and-ws-token-bridge
plan: 02
subsystem: auth
tags: [nextauth, auth.js, oauth, github, next.js, session, middleware, proxy]

# Dependency graph
requires:
  - phase: 05-01
    provides: "auth.ts and auth.config.ts exports (signIn, signOut, auth, handlers)"

provides:
  - "Route protection proxy at apps/web/src/proxy.ts guarding /dashboard and /editor/*"
  - "SessionProvider wrapper at apps/web/src/components/providers.tsx"
  - "Login page at apps/web/src/app/(auth)/login/page.tsx with GitHub OAuth"
  - "SignOutButton reusable client component at apps/web/src/components/sign-out-button.tsx"
  - "Root layout updated with iTECify branding, dark mode, and Providers wrapper"

affects: [phase-06, phase-07, phase-08, dashboard-layout, editor-layout]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Split config proxy pattern: proxy.ts imports auth.config.ts only (no Prisma), keeps Edge runtime safe"
    - "Next.js 16 async searchParams: page components must await searchParams Promise"
    - "Server action for OAuth: form action with 'use server' directive calls signIn directly"

key-files:
  created:
    - apps/web/src/proxy.ts
    - apps/web/src/components/providers.tsx
    - apps/web/src/app/(auth)/login/page.tsx
    - apps/web/src/components/sign-out-button.tsx
  modified:
    - apps/web/src/app/layout.tsx

key-decisions:
  - "proxy.ts exports named 'proxy' (not 'middleware') per Next.js 16 convention — middleware export name changed"
  - "Login page uses inline SVG for GitHub icon — lucide-react v0.x does not export 'Github' icon"
  - "Error display inline on login card (no dedicated error page) — locked decision from research phase"
  - "Dark mode class locked to html element — dark class only, no system preference toggle"

patterns-established:
  - "Login page pattern: async page component, await searchParams, form action with 'use server'"
  - "Proxy imports auth.config.ts only — never auth.ts (prevents Prisma in Edge runtime)"

requirements-completed: [AUTH-01, AUTH-02, AUTH-03, AUTH-04]

# Metrics
duration: 2min
completed: 2026-03-28
---

# Phase 05 Plan 02: Auth Foundation and WS Token Bridge Summary

**GitHub OAuth login page with dark Zinc card, route protection proxy guarding /dashboard and /editor/*, SessionProvider wrapping the app, and reusable SignOutButton component**

## Performance

- **Duration:** 2 min
- **Started:** 2026-03-28T21:08:54Z
- **Completed:** 2026-03-28T21:11:00Z
- **Tasks:** 2
- **Files modified:** 5

## Accomplishments
- Route protection proxy redirects unauthenticated users from /dashboard and /editor/* to /login with callbackUrl
- Login page renders centered dark card with iTECify wordmark, tagline, GitHub sign-in button, and inline error display
- SessionProvider wraps entire app via root layout enabling useSession() throughout
- SignOutButton client component ready for reuse in dashboard and editor layouts

## Task Commits

Each task was committed atomically:

1. **Task 1: Create proxy.ts, SessionProvider wrapper, and update root layout** - `f730767` (feat)
2. **Task 2: Create login page with GitHub sign-in and sign-out header button** - `40893c1` (feat)

**Plan metadata:** _(to be added by final commit)_ (docs: complete plan)

## Files Created/Modified
- `apps/web/src/proxy.ts` - Route protection proxy using auth.config.ts (no Prisma import)
- `apps/web/src/components/providers.tsx` - Client SessionProvider wrapper
- `apps/web/src/app/layout.tsx` - Updated with iTECify branding, dark class, Providers wrapper
- `apps/web/src/app/(auth)/login/page.tsx` - GitHub OAuth login page with dark Zinc card
- `apps/web/src/components/sign-out-button.tsx` - Reusable client sign-out button

## Decisions Made
- proxy.ts exports named `proxy` (not `middleware`) — Next.js 16 changed the convention for route protection
- Login page uses inline SVG GitHub mark instead of lucide-react `Github` icon — lucide-react does not export that icon in the installed version
- Error display is inline on the login card (no dedicated /error page) — aligned with locked decision from research phase

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Replaced non-existent lucide-react Github icon with inline SVG**
- **Found during:** Task 2 (Create login page)
- **Issue:** Plan specified `import { Github } from "lucide-react"` but lucide-react v0.x does not export a `Github` icon — TypeScript compilation failed with TS2305
- **Fix:** Removed the lucide-react import, added a local `GithubIcon` function component rendering the standard GitHub SVG mark (same visual result)
- **Files modified:** apps/web/src/app/(auth)/login/page.tsx
- **Verification:** `npx tsc --noEmit` exits 0
- **Committed in:** `40893c1` (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (1 bug — missing icon export)
**Impact on plan:** Purely cosmetic fix. Functionality and appearance unchanged. No scope creep.

## Issues Encountered
- lucide-react does not include a GitHub icon by name `Github` — resolved by using an inline SVG that renders identically

## User Setup Required
None - no additional external service configuration required beyond what Plan 01 established (AUTH_GITHUB_ID, AUTH_GITHUB_SECRET, AUTH_SECRET env vars).

## Next Phase Readiness
- Auth UI complete: login page, route protection, session management all functional
- SignOutButton ready for dashboard layout (Phase 8)
- Phase 06 (Hocuspocus WS token bridge) can now access session via auth() on the server

---
*Phase: 05-auth-foundation-and-ws-token-bridge*
*Completed: 2026-03-28*
