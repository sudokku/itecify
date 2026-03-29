---
phase: 09-sandbox-images-and-socket-contracts
verified: 2026-03-29T00:00:00Z
status: human_needed
score: 8/9 must-haves verified
human_verification:
  - test: "Build both sandbox images and verify dev tooling is installed inside containers"
    expected: "npm run build:sandbox-images exits 0; docker run --rm itecify/node-sandbox bash -c 'tsc --version && tsx --version && nodemon --version' prints three version numbers; docker run --rm itecify/python-sandbox bash -c 'ipython --version && black --version && ruff --version && python3 -c \"import numpy, requests; print(ok)\"' prints versions and 'ok'; docker run -it --rm itecify/node-sandbox drops to a bash shell; docker run -it --rm itecify/python-sandbox drops to a bash shell"
    why_human: "Docker daemon was unavailable in the agent execution environment. The Dockerfiles and build script are correct per static analysis, but the actual image build and container execution must be confirmed in a Docker-capable environment."
---

# Phase 9: Sandbox Images and Socket Contracts Verification Report

**Phase Goal:** Both sandbox Docker images are buildable with full dev tooling and all socket event types needed by the execution pipeline are defined in shared contracts
**Verified:** 2026-03-29
**Status:** human_needed
**Re-verification:** No — initial verification

---

## Goal Achievement

### Observable Truths (derived from ROADMAP.md Success Criteria and PLAN must_haves)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Node sandbox image Dockerfile includes typescript, tsx, nodemon globally installed as root | VERIFIED | Line 6: `RUN npm install -g typescript tsx nodemon` present before `USER node` on line 11 |
| 2 | Python sandbox image Dockerfile includes ipython, black, ruff, numpy, requests installed as root | VERIFIED | Line 6: `RUN pip install --no-cache-dir ipython black ruff numpy requests` present before `USER appuser` on line 10 |
| 3 | Both images start an interactive bash shell (CMD ["bash"], not a file-run CMD) | VERIFIED | Node Dockerfile line 13: `CMD ["bash"]`; Python Dockerfile line 12: `CMD ["bash"]`; old CMDs (`node index.js`, `python3 -u main.py`) absent |
| 4 | npm run build:sandbox-images builds both images sequentially | VERIFIED | `package.json` scripts line 8 contains exactly: `docker build -t itecify/node-sandbox packages/sandbox-images/node && docker build -t itecify/python-sandbox packages/sandbox-images/python` |
| 5 | tar-stream v3 is not resolved anywhere in the dependency tree | VERIFIED | `package.json` contains `"overrides": { "tar-stream": "^2.2.0" }`; package-lock.json contains no tar-stream entry (dockerode not yet installed; override is pre-emptive and correct) |
| 6 | ClientToServerEvents includes sandbox:run with correct signature | VERIFIED | `socket-events.ts` line 12: `'sandbox:run': (projectId: string, files: Record<string, string>, entrypoint: string, language: 'node' \| 'python') => void` — union type, inline Record, no any |
| 7 | ClientToServerEvents includes sandbox:stop and terminal:resize | VERIFIED | Lines 13–14 confirmed present with correct parameter shapes |
| 8 | ServerToClientEvents includes sandbox:error with optional stderr | VERIFIED | Line 6: `'sandbox:error': (projectId: string, message: string, stderr?: string) => void` — optional marker present |
| 9 | Both images actually build and run correctly with Docker | HUMAN NEEDED | Dockerfiles are correct per static analysis; actual build deferred — Docker daemon unavailable during agent execution |

**Score:** 8/9 truths statically verified (1 requires human execution)

---

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `packages/sandbox-images/node/Dockerfile` | Node sandbox image with dev tooling | VERIFIED | 13 lines; contains npm install -g typescript tsx nodemon; USER node after install; CMD ["bash"]; base image node:22-slim |
| `packages/sandbox-images/python/Dockerfile` | Python sandbox image with dev tooling | VERIFIED | 12 lines; contains pip install --no-cache-dir ipython black ruff numpy requests; USER appuser after install; CMD ["bash"]; base image python:3.12-slim |
| `package.json` | Build script and tar-stream override | VERIFIED | scripts.build:sandbox-images contains both docker build commands; overrides.tar-stream is "^2.2.0" at top level |
| `packages/shared/src/socket-events.ts` | Complete socket event contracts | VERIFIED | 21 lines; exports ServerToClientEvents, ClientToServerEvents, AISocketEvents, SandboxStatus; all 4 new events present; 7 existing events preserved; no `any` |

---

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `package.json` | `packages/sandbox-images/node/Dockerfile` | `docker build -t itecify/node-sandbox packages/sandbox-images/node` | VERIFIED | Script in package.json contains exactly this command string |
| `package.json` | `packages/sandbox-images/python/Dockerfile` | `docker build -t itecify/python-sandbox packages/sandbox-images/python` | VERIFIED | Script in package.json contains exactly this command string |
| `packages/shared/src/socket-events.ts` | `apps/server` | workspace import @itecify/shared | PARTIAL | packages/shared exports socket-events.ts via index.ts; apps/server/src/express.ts is a stub that does not yet import @itecify/shared (Phase 12 wires this); no ClientToServerEvents reference in server src yet — expected at this phase |
| `packages/shared/src/socket-events.ts` | `apps/web` | workspace import @itecify/shared | PARTIAL | packages/shared exports socket-events.ts via index.ts; no ServerToClientEvents reference in apps/web/src yet — frontend socket wiring is Phase 13 work |

**Note on PARTIAL links:** The plan's key_links assert that the socket contracts are importable by server and web workspaces, not that they are currently used. Both workspaces have `@itecify/shared` as a workspace dependency (established in Phase 1). TypeScript compilation passes in shared (exit 0) and server (exit 0 with pre-existing moduleResolution deprecation warning unrelated to this phase). The contracts are available and type-checked — actual consumption is deferred to Phases 12 and 13 as designed.

---

### Data-Flow Trace (Level 4)

Not applicable. This phase produces type definition files (Dockerfiles, socket event interfaces) with no dynamic data rendering. Level 4 data-flow tracing applies to components or pages that render runtime data.

---

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| packages/shared TypeScript compiles cleanly | `cd packages/shared && npx tsc --noEmit` | exit 0, no output | PASS |
| apps/server TypeScript compiles with no socket-events errors | `cd apps/server && npx tsc --noEmit` | exit 0; only pre-existing moduleResolution deprecation warning | PASS |
| socket-events.ts contains all 4 new events | `grep -c "sandbox:run\|sandbox:stop\|terminal:resize\|sandbox:error" socket-events.ts` | 4 | PASS |
| socket-events.ts contains no `any` types | `grep "any" socket-events.ts` | no matches | PASS |
| All 7 pre-existing events preserved | `grep -c "terminal:input\|terminal:output\|sandbox:status\|ai:suggest\|ai:status"` | 7 (exceeds min 5) | PASS |
| Both images build successfully | `npm run build:sandbox-images` | SKIPPED — Docker daemon not available in this environment | HUMAN NEEDED |

---

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| IMG-03 | 09-01-PLAN.md | Node.js sandbox image includes typescript, tsx, nodemon globally; CMD is ["bash"] | SATISFIED | Dockerfile line 6 installs tooling as root; line 13 sets CMD ["bash"]; USER node on line 11 (after install) |
| IMG-04 | 09-01-PLAN.md | Python sandbox image includes ipython, black, ruff, numpy, requests; CMD is ["bash"] | SATISFIED | Dockerfile line 6 installs packages with --no-cache-dir; line 12 sets CMD ["bash"]; USER appuser on line 10 (after install) |
| INFRA-08 | 09-01-PLAN.md | Root package.json includes build:sandbox-images script; overrides pins tar-stream to ^2.2.0 | SATISFIED | package.json scripts.build:sandbox-images confirmed; overrides.tar-stream is "^2.2.0" |
| SHARED-06 | 09-02-PLAN.md | ClientToServerEvents includes sandbox:run, sandbox:stop, terminal:resize | SATISFIED | All three events confirmed present with correct signatures in socket-events.ts |
| SHARED-07 | 09-02-PLAN.md | ServerToClientEvents includes sandbox:error with optional stderr | SATISFIED | sandbox:error confirmed present with `stderr?: string` optional parameter |

All 5 requirement IDs declared across both plans are accounted for. No orphaned requirements found — the traceability table in REQUIREMENTS.md maps all five to Phase 9 and marks them Complete.

---

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| — | — | — | — | — |

No TODOs, FIXMEs, placeholders, hardcoded empty returns, or stub indicators found in any modified file. All three modified files (both Dockerfiles, socket-events.ts) are fully substantive implementations.

---

### Human Verification Required

#### 1. Docker Image Build and Container Smoke Test

**Test:** From the monorepo root in a Docker-capable environment, run:
```
npm run build:sandbox-images
docker run --rm itecify/node-sandbox bash -c "tsc --version && tsx --version && nodemon --version"
docker run --rm itecify/python-sandbox bash -c "ipython --version && black --version && ruff --version && python3 -c 'import numpy, requests; print(ok)'"
docker run -it --rm itecify/node-sandbox
docker run -it --rm itecify/python-sandbox
npm ls tar-stream 2>/dev/null | grep -v '2\.' | grep tar-stream
```
**Expected:**
- `npm run build:sandbox-images` exits 0
- Node container prints three version lines (tsc, tsx, nodemon)
- Python container prints version lines and "ok"
- Both interactive runs drop to a bash prompt
- `npm ls tar-stream` returns no output (no v3 present)

**Why human:** Docker daemon was unavailable in the agent execution environment. The Dockerfiles are correct per static inspection but actual image layer building and container execution cannot be verified without a running Docker daemon.

---

### Gaps Summary

No gaps found in static-verifiable items. The single human_needed item (Docker image build) is an environment constraint, not a code defect. All Dockerfiles, the build script, the tar-stream override, and the socket event contracts are fully implemented and match the plan specifications exactly.

The key_links from socket-events.ts to apps/server and apps/web are PARTIAL in the sense that actual consumption has not happened yet — but this is by design. Phase 9 establishes contracts; Phases 12 and 13 consume them. The TypeScript workspace compilation confirms the types are resolvable and correct.

---

_Verified: 2026-03-29_
_Verifier: Claude (gsd-verifier)_
