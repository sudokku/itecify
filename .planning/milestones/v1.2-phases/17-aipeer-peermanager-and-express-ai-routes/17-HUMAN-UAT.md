---
status: partial
phase: 17-aipeer-peermanager-and-express-ai-routes
source: [17-VERIFICATION.md]
started: 2026-03-30T00:00:00Z
updated: 2026-03-30T00:00:00Z
---

## Current Test

[awaiting human testing]

## Tests

### 1. End-to-end ai:suggest flow with running server
expected: Client receives `thinking` immediately, then `streaming` once AIPeer connects to Hocuspocus, then individual Y.Doc updates as tokens stream into the `ai-suggestions` Y.Map, then `done` when generation completes.
result: [pending]

### 2. Accept suggestion modifies editor content
expected: The suggestion code appears inserted at the correct line in the editor for all connected clients simultaneously after POST /api/ai/accept with the returned suggestionId.
result: [pending]

### 3. PeerManager idle teardown fires after human disconnect
expected: Server logs show the AIPeer for that room being destroyed 30 seconds after the last human disconnected from awareness.
result: [pending]

## Summary

total: 3
passed: 0
issues: 0
pending: 3
skipped: 0
blocked: 0

## Gaps
