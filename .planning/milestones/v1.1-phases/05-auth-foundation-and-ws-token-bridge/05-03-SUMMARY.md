---
phase: 05-auth-foundation-and-ws-token-bridge
plan: 03
subsystem: auth
tags: [jwt, jose, next-auth, auth-js, websocket, hocuspocus, hs256]

# Dependency graph
requires:
  - phase: 05-auth-foundation-and-ws-token-bridge (plan 01)
    provides: auth.ts with auth() wrapper, Auth.js split config with session.user.id populated via JWT callback

provides:
  - GET /api/auth/ws-token endpoint that mints 5-minute HS256 JWTs for Hocuspocus authentication
  - Sole coupling point between Next.js auth and Hocuspocus (both share only AUTH_SECRET)

affects:
  - phase-06-hocuspocus-server (will verify tokens with jose.jwtVerify())
  - any frontend code fetching /api/auth/ws-token before connecting to Hocuspocus

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "auth() wrapper for Next.js App Router GET handlers — gives req.auth access to session"
    - "HS256 JWT minting with jose SignJWT, TextEncoder().encode(AUTH_SECRET) as key"
    - "Minimal JWT claims: sub (user ID) + iat + exp only — no extra claims"

key-files:
  created:
    - apps/web/src/app/api/auth/ws-token/route.ts
  modified: []

key-decisions:
  - "Minimal JWT claims (sub + exp only) — Hocuspocus only needs user identity to authorize doc access"
  - "AUTH_SECRET is the sole shared secret — no additional WS-specific secret needed"
  - "5-minute expiry balances security (short window) with usability (reconnect within session)"

patterns-established:
  - "WS token minting pattern: auth() wrapper + SignJWT + TextEncoder().encode(AUTH_SECRET)"
  - "Route returns { token } on 200, { error: 'Unauthorized' } on 401"

requirements-completed: [WSTK-01]

# Metrics
duration: 5min
completed: 2026-03-28
---

# Phase 05 Plan 03: WS Token Bridge Endpoint Summary

**GET /api/auth/ws-token endpoint minting 5-minute HS256 JWTs from Auth.js sessions, using jose SignJWT signed with AUTH_SECRET — sole coupling point between Next.js auth and Hocuspocus**

## Performance

- **Duration:** ~5 min
- **Started:** 2026-03-28T21:10:00Z
- **Completed:** 2026-03-28T21:15:00Z
- **Tasks:** 1
- **Files modified:** 1

## Accomplishments
- Created `/api/auth/ws-token` route wrapped with `auth()` from Auth.js
- Mints HS256 JWT with `sub` (user ID), `iat`, and `exp` (5 minutes) using `jose.SignJWT`
- Returns 401 with `{ error: "Unauthorized" }` for unauthenticated requests
- Returns 200 with `{ token }` for authenticated sessions
- TypeScript compilation passes with zero errors

## Task Commits

Each task was committed atomically:

1. **Task 1: Create WS token endpoint** - `c1ca879` (feat)

**Plan metadata:** (docs commit — see below)

## Files Created/Modified
- `apps/web/src/app/api/auth/ws-token/route.ts` - WS token minting endpoint (GET, auth()-wrapped, HS256 JWT, 5m expiry)

## Decisions Made
- Minimal JWT claims (sub + exp only) per locked decision in STATE.md — Hocuspocus needs only user identity
- AUTH_SECRET is the single shared secret — no separate WS secret needed, reducing key management complexity
- 5-minute expiry: short enough to limit exposure, long enough for reconnect scenarios within a session

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None — `jose` was already installed (v6.2.2), `auth.ts` export matched expected interface, TypeScript passed on first attempt.

## User Setup Required
None - no external service configuration required. AUTH_SECRET from `.env` is reused (already set up in Plan 01).

## Next Phase Readiness
- WS token endpoint is live and verified — Phase 6 Hocuspocus can call `jose.jwtVerify(token, new TextEncoder().encode(AUTH_SECRET))` to validate incoming connections
- Frontend WebSocket connection flow can now: (1) fetch `/api/auth/ws-token`, (2) pass token as query param or header to Hocuspocus at port 3001

---
*Phase: 05-auth-foundation-and-ws-token-bridge*
*Completed: 2026-03-28*
