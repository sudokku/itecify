---
phase: 17-aipeer-peermanager-and-express-ai-routes
plan: "02"
subsystem: server-ai-pipeline
tags: [ai, socket.io, express, peer-manager, routes]
dependency_graph:
  requires: ["17-01"]
  provides: ["18-01"]
  affects: ["apps/server/src/express.ts", "apps/server/src/ai-socket.ts", "apps/server/src/routes/ai.router.ts"]
tech_stack:
  added: []
  patterns: ["factory-function router", "fire-and-forget async IIFE", "service JWT via jose SignJWT"]
key_files:
  created:
    - apps/server/src/ai-socket.ts
  modified:
    - apps/server/src/routes/ai.router.ts
    - apps/server/src/express.ts
decisions:
  - "triggerSuggestion emits to io.to(projectId) room (bare projectId, not project:projectId) — AI status room uses projectId directly per D-13"
  - "createAIRouter factory function receives io + peerManager — avoids module-scope singleton, enables test injection"
  - "Service JWT uses SignJWT with sub=ai-service — matches Hocuspocus onAuthenticate pattern from Phase 6"
  - "PeerManager and AI router wired inside start() — depends on async JWT generation, cannot be at module scope"
  - "Shutdown registers process.on inside start() — only location with peerManager reference"
metrics:
  duration: "75s"
  completed_date: "2026-03-30"
  tasks_completed: 2
  files_changed: 3
---

# Phase 17 Plan 02: Express AI Routes and Socket.io Wiring Summary

**One-liner:** Socket.io ai:suggest handler and POST /api/ai/suggest|accept|reject routes wired to PeerManager via shared triggerSuggestion, with service JWT auth at startup.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Create ai-socket.ts with triggerSuggestion and registerAISocket | aa2122e | apps/server/src/ai-socket.ts |
| 2 | Add POST routes for suggest/accept/reject and wire PeerManager into express.ts | 74e4f0c | apps/server/src/routes/ai.router.ts, apps/server/src/express.ts |

## What Was Built

### ai-socket.ts

New file implementing two exports:

- `triggerSuggestion(projectId, prompt, fileKey, io, peerManager)` — generates a UUID `suggestionId`, emits `ai:status thinking` to the project room, fires the async pipeline (getOrCreate -> streamSuggestion -> done|error) as a detached IIFE, and returns `suggestionId` immediately. This lets both the Socket.io handler and the HTTP route respond quickly without awaiting the full AI stream.

- `registerAISocket(io, peerManager)` — wires the `ai:suggest` Socket.io handler. On each event, the socket joins the `projectId` room (so it receives `ai:status` broadcasts) and calls `triggerSuggestion`.

### ai.router.ts (updated)

Changed from bare `const aiRouter` export to `createAIRouter(io, peerManager): Router` factory. Added three POST routes:

- `POST /api/ai/suggest` — validates `projectId`, `prompt`, `fileKey`, calls `triggerSuggestion`, returns `{ suggestionId }`.
- `POST /api/ai/accept` — validates `projectId`, `suggestionId`, calls `peerManager.getOrCreate(projectId).acceptSuggestion(suggestionId)`. Accept applies suggestion code to `Y.Text` at the correct char offset via `ydoc.transact()`, returns `{ status: 'accepted', suggestionId }`.
- `POST /api/ai/reject` — same pattern, calls `rejectSuggestion`, updates suggestion status to 'rejected' atomically, returns `{ status: 'rejected', suggestionId }`.

GET `/status` endpoint is preserved unchanged.

### express.ts (updated)

- Imports `PeerManager` from `@itecify/ai-peer`, `SignJWT` from `jose`, `registerAISocket` from `./ai-socket`, `createAIRouter` from `./routes/ai.router`.
- `start()` now generates a service JWT (HS256, sub=`ai-service`) using `AUTH_SECRET`, creates a `PeerManager` instance, calls `createAIRouter(io, peerManager)` and `registerAISocket(io, peerManager)`.
- Shutdown handler (inside `start()` to capture `peerManager`) calls `peerManager.destroyAll()` before `pool.drain()` — ensures all AI peer Y.Doc connections are flushed and closed cleanly.

## Verification

All TypeScript checks pass:
- `npx tsc --noEmit -p apps/server/tsconfig.json` — clean
- `npx tsc --noEmit -p packages/ai-peer/tsconfig.json` — clean

All plan verification grep checks pass:
- `triggerSuggestion` used in both `ai-socket.ts` and `ai.router.ts`
- `registerAISocket(io` called in `express.ts`
- `PeerManager` instantiated in `express.ts`
- `createAIRouter` called in `express.ts`
- `destroyAll` called in shutdown handler
- `acceptSuggestion` and `rejectSuggestion` wired in router
- `/accept` and `/reject` POST endpoints defined

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None — all routes delegate to real AIPeer/PeerManager implementations from Plan 01.

## Self-Check: PASSED
