---
status: complete
phase: 05-auth-foundation-and-ws-token-bridge
source: [05-01-SUMMARY.md, 05-02-SUMMARY.md, 05-03-SUMMARY.md]
started: 2026-03-28T21:30:00Z
updated: 2026-03-28T21:30:00Z
---

## Current Test

number: done
name: All tests complete
awaiting: none

## Tests

### 1. Cold Start Smoke Test
expected: Kill any running dev servers. Start fresh with `npm run dev` (or `cd apps/web && npm run dev`). Server boots without errors, homepage loads successfully.
result: PASS — required env setup fixes (dotenv loading in prisma.config.ts, next.config.ts, and PrismaClient v7 adapter)

### 2. Login Page Renders
expected: Navigate to http://localhost:3000/login. You should see a centered dark card with the iTECify wordmark, a tagline, and a "Sign in with GitHub" button with a GitHub icon.
result: PASS

### 3. Route Protection Redirect
expected: While not logged in, navigate to http://localhost:3000/dashboard. You should be redirected to /login with a callbackUrl query parameter. Same for http://localhost:3000/editor/anything.
result: PASS

### 4. GitHub OAuth Sign-In
expected: On the login page, click "Sign in with GitHub". You should be redirected to GitHub's OAuth consent screen. After approving, you should be redirected back to the app (to the callbackUrl or homepage). Your session should be active.
result: PASS — OAuth completes, redirects to /dashboard (404 expected — dashboard UI is Phase 8)

### 5. WS Token Endpoint (Unauthenticated)
expected: While not logged in, open a new browser tab and navigate to http://localhost:3000/api/auth/ws-token. You should see a JSON response: `{ "error": "Unauthorized" }` with HTTP status 401.
result: PASS

### 6. WS Token Endpoint (Authenticated)
expected: While logged in, navigate to http://localhost:3000/api/auth/ws-token. You should see a JSON response containing `{ "token": "eyJ..." }` — a valid JWT string. The token should be a short-lived HS256 JWT.
result: PASS

## Summary

total: 6
passed: 6
issues: 0
pending: 0
skipped: 0

## Gaps

[none yet]
