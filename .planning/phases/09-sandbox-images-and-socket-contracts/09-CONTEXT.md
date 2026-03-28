# Phase 9: Sandbox Images and Socket Contracts - Context

**Gathered:** 2026-03-29
**Status:** Ready for planning

<domain>
## Phase Boundary

Two deliverables:
1. Upgrade both sandbox Docker images to include full dev tooling (Node image: typescript, tsx, nodemon; Python image: ipython, black, ruff, numpy, requests) and change CMD to interactive bash
2. Extend `packages/shared/src/socket-events.ts` with all socket event types needed by the execution pipeline: `sandbox:run`, `sandbox:stop`, `terminal:resize` (client→server) and `sandbox:error` (server→client)
3. Add `build:sandbox-images` script to root package.json
4. Add `tar-stream@^2.2.0` override to root package.json

**Scope anchor:** This phase delivers contracts and buildable images only. No SandboxManager, no pool, no socket server — those are Phases 10–12.

</domain>

<decisions>
## Implementation Decisions

### Socket Event Type Design
- **D-01:** `files` parameter in `sandbox:run` uses `Record<string, string>` inline (no named alias). Filename → file content. Consistent with how Y.Map<Y.Text> already exposes strings throughout the codebase.
- **D-02:** `language` parameter is typed as `'node' | 'python'` union — not `string`. TypeScript catches unknown languages at compile time. v2 adds more languages; the union expands then.
- **D-03:** Full sandbox:run signature: `'sandbox:run': (projectId: string, files: Record<string, string>, entrypoint: string, language: 'node' | 'python') => void`
- **D-04:** `sandbox:error` signature: `'sandbox:error': (projectId: string, message: string, stderr?: string) => void` — stderr is optional (per SHARED-07)
- **D-05:** `terminal:resize` signature: `'terminal:resize': (cols: number, rows: number) => void`
- **D-06:** `sandbox:stop` signature: `'sandbox:stop': (projectId: string) => void`

### Dockerfile Package Install Strategy
- **D-07:** Install packages **unpinned** (no version numbers). `npm install -g typescript tsx nodemon` / `pip install --no-cache-dir ipython black ruff numpy requests`. Dev sandbox \u2014 freshness and automatic security patches matter more than byte-for-byte reproducibility.
- **D-08:** Both images keep the `--no-cache-dir` pip flag to reduce image layer size.

### Base Image Choice
- **D-09:** Node image: **`node:22-slim`** (keep existing). Python image: **`python:3.12-slim`** (keep existing). Both use glibc \u2014 numpy, ruff (Rust-compiled wheels), and system packages work without workarounds. Alpine would require source builds for numpy.

### Build Script
- **D-10:** Root `build:sandbox-images` script is **inline sequential** in package.json:
  ```
  "build:sandbox-images": "docker build -t itecify/node-sandbox packages/sandbox-images/node && docker build -t itecify/python-sandbox packages/sandbox-images/python"
  ```
  Fails fast on first error. No extra files or dependencies.

### tar-stream Override
- **D-11:** Add `"overrides": { "tar-stream": "^2.2.0" }` to root package.json. Prevents dockerode's putArchive from breaking when tar-stream v3 is resolved by a transitive dependency.

### Claude's Discretion
- Dockerfile layer ordering (COPY vs RUN order) — standard practice applies
- Whether to add a HEALTHCHECK to images — out of scope for this phase
- TypeScript compiler verification approach for the socket contract additions

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requirements (must satisfy exactly)
- `.planning/REQUIREMENTS.md` §IMG-03 — Node.js sandbox image includes typescript, tsx, nodemon globally; CMD is `["bash"]`
- `.planning/REQUIREMENTS.md` §IMG-04 — Python sandbox image includes ipython, black, ruff, numpy, requests; CMD is `["bash"]`
- `.planning/REQUIREMENTS.md` §INFRA-08 — Root `build:sandbox-images` script + `overrides` for tar-stream@^2.2.0
- `.planning/REQUIREMENTS.md` §SHARED-06 — ClientToServerEvents additions: sandbox:run, sandbox:stop, terminal:resize
- `.planning/REQUIREMENTS.md` §SHARED-07 — ServerToClientEvents additions: sandbox:error with optional stderr

### Existing Code (must read before modifying)
- `packages/sandbox-images/node/Dockerfile` — current minimal Node image (base: node:22-slim, non-root via built-in node user)
- `packages/sandbox-images/python/Dockerfile` — current minimal Python image (base: python:3.12-slim, non-root via useradd appuser uid 1000)
- `packages/shared/src/socket-events.ts` — current socket contract (missing sandbox:run, sandbox:stop, terminal:resize, sandbox:error)
- `package.json` (root) — current scripts section (no build:sandbox-images, no overrides)

### Phase Success Criteria (from ROADMAP.md §Phase 9)
1. `npm run build:sandbox-images` builds both images with no errors
2. Both images start interactive bash when run with `docker run -it`
3. TypeScript compilation succeeds across all workspaces after socket-events.ts additions
4. `npm ls tar-stream` confirms no v3 in the dependency tree

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- Node Dockerfile already has correct non-root setup (`USER node` — built-in uid 1000). Just needs dev tools added and CMD changed.
- Python Dockerfile already has correct non-root setup (`useradd -m -u 1000 appuser`). Just needs dev tools added and CMD changed.
- `packages/shared/src/socket-events.ts` already exports `SandboxStatus`, `ServerToClientEvents`, `ClientToServerEvents`, `AISocketEvents` — additions slot into existing interfaces.

### Established Patterns
- Shared types use TypeScript strict mode, no `any` casts — maintain this in all socket event additions
- Python Dockerfile uses `--no-cache-dir` convention on pip installs — maintain for new packages

### Integration Points
- `packages/shared` is imported by `apps/web` and `apps/server` — socket-events.ts changes must compile cleanly in both TypeScript contexts
- Phase 10 (SandboxManager) consumes `sandbox:run`, `sandbox:stop` events directly from this contract
- Phase 13 (Frontend Terminal) consumes `sandbox:error`, `terminal:resize`, `terminal:output` from this contract

</code_context>

<specifics>
## Specific Ideas

No specific requirements beyond what's in requirements — open to standard approaches.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 09-sandbox-images-and-socket-contracts*
*Context gathered: 2026-03-29*
