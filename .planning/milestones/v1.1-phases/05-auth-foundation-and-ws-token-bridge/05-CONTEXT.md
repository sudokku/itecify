# Phase 5: Auth Foundation and WS Token Bridge - Context

**Gathered:** 2026-03-28
**Status:** Ready for planning

<domain>
## Phase Boundary

Users can authenticate via GitHub OAuth and the application can issue a short-lived JWT that Hocuspocus can verify. This phase delivers: NextAuth.js v5 with GitHub OAuth, protected routes via Edge-compatible middleware, Prisma database migration for auth models, and the `/api/auth/ws-token` endpoint that mints HS256 JWTs for Hocuspocus consumption.

**Not in scope:** Dashboard UI (Phase 8), Hocuspocus server itself (Phase 6), editor routes (Phase 7).

</domain>

<decisions>
## Implementation Decisions

### Login Page Presentation
- Minimal dark card centered on dark background (Zinc theme, matching shadcn/ui New York style)
- Text wordmark "iTECify" (no logo asset yet — replace later)
- Short tagline underneath: "Real-time collaborative coding sandbox"
- Single "Sign in with GitHub" button with GitHub icon
- Dark mode only — no system preference toggling
- Uses existing shadcn/ui Card component

### WS Token Lifetime & Renewal
- WS JWT lifetime: 5 minutes (short-lived, minimizes theft exposure)
- Silent auto-refresh: client fetches a new token before expiry and reconnects seamlessly — user never notices
- Minimal JWT claims: `sub` (user ID) + `exp` (expiry) only — no room/project scoping in token
- Room-level authorization handled at Hocuspocus `onAuthenticate` level (Phase 6)
- Algorithm: HS256, signed with AUTH_SECRET (shared between Next.js and Hocuspocus)

### Auth Error & Redirect UX
- Unauthenticated access to protected routes (/dashboard, /editor/*) redirects to /login with `callbackUrl` query param
- After successful sign-in, user lands back at their intended destination via callbackUrl
- GitHub OAuth failure: redirect back to /login with error message inline ("GitHub sign-in failed. Please try again.")
- No dedicated error page — errors shown on the login page itself
- Simple sign-out button visible in this phase (minimal, in header/layout) — users need it for testing and account switching

### Session Duration & Strategy
- Auth.js JWT strategy (stateless cookies, no DB lookup per request)
- Session lifetime: 30 days with sliding expiry
- Edge Runtime compatible — JWT strategy works in Next.js middleware without Prisma
- Expired sessions: silent redirect to /login with callbackUrl (no toast/notification)

### Auth.js Split Config (carried forward from STATE.md)
- Mandatory from day one: `auth.config.ts` (Edge-safe, no Prisma) + `auth.ts` (full, with PrismaAdapter)
- Middleware imports from `auth.config.ts` only
- Server components and API routes import from `auth.ts`

### Claude's Discretion
- Exact font styling for the wordmark
- GitHub button color/styling within shadcn/ui conventions
- Sign-out button placement (header vs dropdown vs floating)
- Auto-refresh timing strategy (refresh at 80% of TTL, or on WS disconnect, etc.)
- Prisma migration naming convention

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Authentication Requirements
- `.planning/REQUIREMENTS.md` — AUTH-01 through AUTH-06, WSTK-01: exact acceptance criteria for auth and WS token
- `.planning/ROADMAP.md` §Phase 5 — Success criteria (5 items) that must all pass

### Project Architecture
- `.planning/PROJECT.md` — Two-port architecture, AUTH_* env prefix convention, tech stack constraints
- `CLAUDE.md` — Port assignments, Y.Doc structure, Auth.js v5 uses AUTH_* prefix

### Prior Phase Context
- `.planning/phases/01-monorepo-scaffold-and-integration-contracts/01-CONTEXT.md` — shadcn/ui New York/Zinc decisions, thin stub philosophy

### Existing Infrastructure
- `apps/server/prisma/schema.prisma` — User, Account, Session, VerificationToken, Project models already defined
- `.env.example` — AUTH_SECRET, AUTH_GITHUB_ID, AUTH_GITHUB_SECRET already documented
- `packages/shared/src/constants.ts` — PORTS object (3000, 3001, 3002, 5432)
- `apps/web/src/app/(auth)/layout.tsx` — Empty auth route group layout, ready for login page
- `apps/web/src/app/(dashboard)/layout.tsx` — Empty dashboard route group layout

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- shadcn/ui Card component (New York variant): use for login card
- shadcn/ui Button component: use for GitHub sign-in button
- Zinc color palette with CSS variables: dark theme already configured
- Route groups `(auth)` and `(dashboard)`: empty layouts ready for pages

### Established Patterns
- TypeScript strict mode, ES2022 target
- npm workspaces — `@itecify/shared` importable from all apps
- Thin stubs pattern — server stubs just bind to port, real logic added per phase
- `concurrently` for parallel dev startup

### Integration Points
- `apps/web/src/app/layout.tsx` — Root layout, needs SessionProvider wrapper
- `apps/web/src/app/(auth)/` — Login page goes here
- `apps/server/prisma/schema.prisma` — Auth models exist, need migration
- `.env.example` — Auth env vars already documented
- No middleware.ts exists yet — clean creation point
- `apps/web/package.json` — Needs next-auth, @auth/prisma-adapter dependencies
- `apps/server/package.json` — Needs @prisma/client

</code_context>

<specifics>
## Specific Ideas

No specific requirements — open to standard approaches. All decisions follow recommended patterns for Auth.js v5 + Next.js 15 App Router.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 05-auth-foundation-and-ws-token-bridge*
*Context gathered: 2026-03-28*
