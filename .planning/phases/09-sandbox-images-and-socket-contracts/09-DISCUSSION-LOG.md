# Phase 9: Sandbox Images and Socket Contracts - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-03-29
**Phase:** 09-sandbox-images-and-socket-contracts
**Areas discussed:** files type in sandbox:run, Dockerfile package pinning, Image base choice, build:sandbox-images script

---

## `files` Type in sandbox:run

| Option | Description | Selected |
|--------|-------------|----------|
| `Record<string, string>` inline | No named type. filename → file content. Simple, zero extra exports, consistent with Y.Map<Y.Text> string pattern. | ✓ |
| Named `FileMap` interface | Export `FileMap = Record<string, string>` alias. More readable callsites, expandable later. | |
| Array of file objects | `{ path: string; content: string }[]` — explicit fields, easier to iterate. More verbose to construct. | |

**User's choice:** `Record<string, string>` inline

---

**Follow-up: `language` parameter type**

| Option | Description | Selected |
|--------|-------------|----------|
| `'node' \| 'python'` union | Strict union. TypeScript catches unknown languages at compile time. v2 expands the union. | ✓ |
| `string` | Loose. No compile-time check. Easier to add languages without touching the contract. | |

**User's choice:** `'node' | 'python'` union

---

## Dockerfile Package Pinning

| Option | Description | Selected |
|--------|-------------|----------|
| Unpinned | `npm install -g typescript tsx nodemon` / `pip install ipython black ruff numpy requests`. Latest compatible versions, auto security patches. | ✓ |
| Pinned versions | Lock to specific versions (typescript@5.7.3, ipython==8.32.0, etc). Reproducible builds, manual updates. | |

**User's choice:** Unpinned

---

## Image Base Choice

| Option | Description | Selected |
|--------|-------------|----------|
| Keep slim variants | `node:22-slim` and `python:3.12-slim`. Uses glibc — numpy, ruff (Rust wheels), system packages work without workarounds. ~150-180MB each. | ✓ |
| Switch to alpine | `node:22-alpine` and `python:3.12-alpine`. Smaller base (~50MB), but musl libc breaks numpy/ruff glibc wheels. Would require source builds. | |

**User's choice:** Keep slim variants

---

## build:sandbox-images Script

| Option | Description | Selected |
|--------|-------------|----------|
| Inline sequential | Two `docker build` commands chained with `&&` in package.json. Simple, no extra files, fails fast. | ✓ |
| Shell script | `scripts/build-sandbox-images.sh` with error handling. More maintainable if logic grows. Overkill for two images. | |
| Parallel with npm-run-all | Build both in parallel. Faster but interleaved output is hard to debug. Adds dev dependency. | |

**User's choice:** Inline sequential

---

## Claude's Discretion

- Dockerfile layer ordering and cache structure
- Whether to add HEALTHCHECK to images (deferred: out of scope)
- TypeScript compiler verification approach for socket contract additions

## Deferred Ideas

None raised during discussion.
