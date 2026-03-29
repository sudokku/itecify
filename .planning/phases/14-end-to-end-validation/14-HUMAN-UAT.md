---
status: partial
phase: 14-end-to-end-validation
source: [14-VERIFICATION.md]
started: 2026-03-29T10:35:00Z
updated: 2026-03-29T10:35:00Z
---

## Current Test

[awaiting human testing]

## Tests

### 1. Page loads without auth
expected: Language selector (Node.js default), textarea pre-filled with `console.log('hello from iTECify!')`, Run button, and xterm.js terminal visible — no login redirect, no auth error
result: [pending]

### 2. Node.js execution — enter `console.log('hello')` and click Run
expected: `hello` appears in the terminal within 2 seconds; sandbox status indicator returns to `idle`
result: [pending]

### 3. Python execution — switch to Python, enter `print('hello')`, click Run
expected: `hello` appears in the terminal within 2 seconds; sandbox status returns to `idle`
result: [pending]

### 4. Infinite loop timeout — enter `while(true) {}` (Node.js), click Run, wait 30 seconds
expected: Timeout/error message appears in terminal (red text); page remains usable after timeout
result: [pending]

## Summary

total: 4
passed: 0
issues: 0
pending: 4
skipped: 0
blocked: 0

## Gaps
