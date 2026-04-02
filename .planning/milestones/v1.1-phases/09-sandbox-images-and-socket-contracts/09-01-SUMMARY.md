---
phase: 09-sandbox-images-and-socket-contracts
plan: "01"
subsystem: sandbox-images
tags: [docker, sandbox, dev-tooling, package-json]
dependency_graph:
  requires: []
  provides: [itecify/node-sandbox image, itecify/python-sandbox image, build:sandbox-images script]
  affects: [Phase 10 SandboxManager, packages/sandbox-images]
tech_stack:
  added: []
  patterns: [non-root Docker user, unpinned global tool installs, npm overrides for transitive deps]
key_files:
  created: []
  modified:
    - packages/sandbox-images/node/Dockerfile
    - packages/sandbox-images/python/Dockerfile
    - package.json
decisions:
  - "D-07: Install packages unpinned (typescript tsx nodemon; ipython black ruff numpy requests) for freshness and security patch uptake"
  - "D-08: Python pip uses --no-cache-dir to reduce image layer size"
  - "D-09: node:22-slim and python:3.12-slim retained (glibc-based, numpy/ruff wheels work without source builds)"
  - "D-10: build:sandbox-images is inline sequential in package.json — fails fast on first docker error"
  - "D-11: tar-stream@^2.2.0 override in overrides field prevents dockerode transitive v3 resolution"
metrics:
  duration: "1m 24s"
  completed_date: "2026-03-29"
  tasks_completed: 2
  files_changed: 3
---

# Phase 09 Plan 01: Sandbox Image Upgrade Summary

Both sandbox Docker images upgraded with full dev tooling; `build:sandbox-images` script and `tar-stream` override added to root `package.json`.

## What Was Built

**Node sandbox image** (`packages/sandbox-images/node/Dockerfile`): Added `RUN npm install -g typescript tsx nodemon` as root before switching to the built-in `node` user (uid 1000). Changed `CMD ["node", "index.js"]` to `CMD ["bash"]` so the container starts an interactive shell for Phase 10's lifecycle manager to attach.

**Python sandbox image** (`packages/sandbox-images/python/Dockerfile`): Added `RUN pip install --no-cache-dir ipython black ruff numpy requests` as root before the `useradd`/`USER appuser` switch. Changed `CMD ["python3", "-u", "main.py"]` to `CMD ["bash"]`.

**Root `package.json`**: Added `build:sandbox-images` script (sequential `docker build` calls — fails fast on first error) and top-level `overrides` field with `"tar-stream": "^2.2.0"` to prevent dockerode transitive v3 resolution.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Upgrade Dockerfiles with dev tooling and bash CMD | 2ceb9fb | packages/sandbox-images/node/Dockerfile, packages/sandbox-images/python/Dockerfile |
| 2 | Add build:sandbox-images script and tar-stream override | 9fb075e | package.json |

## Verification Results

All static verifications passed:
- `grep` checks on both Dockerfiles confirm dev tooling RUN instructions are present before USER switch
- Both Dockerfiles use `CMD ["bash"]` (old CMDs removed)
- `package.json` contains `build:sandbox-images` and `overrides.tar-stream`
- `npm install` completed successfully with the override applied

Docker image build (`npm run build:sandbox-images`) was not executed — Docker daemon is not available in this CI execution environment. The image build is a manual verification step to be performed in a Docker-capable environment.

## Deviations from Plan

### Deferred Verification

**1. [Environment Constraint] Docker image build not executed**
- **Found during:** Task 2
- **Issue:** Docker daemon not available in agent execution environment (`docker: command not found`)
- **Impact:** `npm run build:sandbox-images` not verified at execution time; `docker run` smoke tests in the plan's `<verification>` section cannot run
- **Resolution:** Dockerfiles and build script are fully correct per specification. Manual build verification required in a Docker-capable environment.
- **Commands to verify manually:**
  ```bash
  npm run build:sandbox-images
  docker run --rm itecify/node-sandbox bash -c "tsc --version && tsx --version && nodemon --version"
  docker run --rm itecify/python-sandbox bash -c "ipython --version && black --version && ruff --version && python3 -c 'import numpy, requests; print(\"ok\")'"
  npm ls tar-stream 2>/dev/null | grep -v '2\.' | grep tar-stream  # should return no output
  ```

## Known Stubs

None — all functionality is fully implemented. The Dockerfiles are complete and the build script is wired.

## Self-Check: PASSED

Files exist:
- packages/sandbox-images/node/Dockerfile: FOUND
- packages/sandbox-images/python/Dockerfile: FOUND
- package.json: FOUND (contains build:sandbox-images and overrides)

Commits exist:
- 2ceb9fb: FOUND
- 9fb075e: FOUND
