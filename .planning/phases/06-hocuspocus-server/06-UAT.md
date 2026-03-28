---
status: diagnosed
phase: 06-hocuspocus-server
source: [06-01-SUMMARY.md]
started: 2026-03-29T07:30:00Z
updated: 2026-03-29T08:00:00Z
---

## Current Test

[testing complete]

## Tests

### 1. Cold Start Smoke Test
expected: Kill any running server. Run `cd apps/server && npm run dev:hocuspocus`. Server boots without errors and prints a message containing "Hocuspocus" and "Ready" on port 3001. SQLite extension is mentioned in startup output. No crash, no unhandled promise rejection.
result: pass

### 2. JWT Auth Rejection (No Token)
expected: With the server running, open a WebSocket connection to `ws://localhost:3001` WITHOUT sending a token (e.g. using browser console: `new WebSocket('ws://localhost:3001')`). The connection should be rejected/closed almost immediately — it should NOT stay open. Close code 4401 if visible.
result: issue
reported: "Raw WebSocket connection stays open (readyState: 1 OPEN). Hocuspocus onAuthenticate only fires on protocol-level handshake, not transport-level. Unauthenticated bare WS connections are accepted and remain open."
severity: major

### 3. JWT Auth Acceptance (Valid Token)
expected: Start the Next.js frontend (`npm run dev` in apps/web), sign in with GitHub OAuth, then check browser Network tab or console for a WebSocket connection to `ws://localhost:3001`. The connection should upgrade successfully and stay open (101 Switching Protocols). If the editor page isn't wired yet, you can test by calling `/api/auth/ws-token` to get a token, then connecting with `new WebSocket('ws://localhost:3001/room-test?token=YOUR_TOKEN')`.
result: skipped
reason: Blocked by test 2 issue — bare WebSocket connections bypass Hocuspocus protocol-level auth. Needs a real Y.js client (HocuspocusProvider) to verify, which is wired in Phase 7.

### 4. Y.Doc Seeding (Canonical Keys)
expected: After a successful authenticated connection to a NEW room, the server should seed the Y.Doc with 4 keys: `files` (Y.Map), `fileTree` (Y.Array), `ai-suggestions` (Y.Map), `metadata` (Y.Map). You can verify by checking server logs or by inspecting the Y.Doc on the client side if a Y.js client is available.
result: skipped
reason: Requires Y.js client (HocuspocusProvider) to trigger onLoadDocument hook. Will be verified in Phase 7 when editor connects.

### 5. SQLite Database Creation
expected: After at least one client connects, check that `apps/server/data/hocuspocus.db` exists on disk. The file should be non-empty (SQLite database). Before first connection, only the `apps/server/data/` directory should exist (lazy init).
result: pass

### 6. Environment Configuration
expected: `.env.example` contains `HOCUSPOCUS_DB_PATH=data/hocuspocus.db`. `.gitignore` contains `apps/server/data/`. Copying `.env.example` to `.env` provides working defaults with no additional configuration needed for the Hocuspocus server.
result: pass

## Summary

total: 6
passed: 3
issues: 1
pending: 0
skipped: 2

## Gaps

- truth: "Unauthenticated WebSocket connections to port 3001 should be rejected/closed immediately"
  status: failed
  reason: "User reported: Raw WebSocket connection stays open (readyState: 1 OPEN). Hocuspocus onAuthenticate only fires on protocol-level handshake, not transport-level. Unauthenticated bare WS connections are accepted and remain open."
  severity: major
  test: 2
  root_cause: "onAuthenticate is a Y.js protocol-layer hook, not transport-layer. It only fires when a client sends MessageType.Auth. Bare WS connections never trigger it. Hocuspocus has an onUpgrade hook that intercepts HTTP upgrade before WS handshake completes — this is the correct place for transport-level auth."
  artifacts:
    - path: "apps/server/src/hocuspocus.ts"
      issue: "Missing onUpgrade hook for transport-level JWT validation"
  missing:
    - "Add onUpgrade hook that extracts JWT from Authorization header or ?token= query param, validates with jwtVerify, and destroys socket with HTTP 401 on failure"
    - "Keep existing onAuthenticate for defense-in-depth at Y.js protocol layer"
  debug_session: ".planning/debug/hocuspocus-bare-ws-auth.md"
