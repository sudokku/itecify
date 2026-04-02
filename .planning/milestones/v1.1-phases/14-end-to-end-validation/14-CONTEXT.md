# Phase 14: End-to-End Validation - Context

**Gathered:** 2026-03-29
**Status:** Ready for planning

<domain>
## Phase Boundary

Build a standalone `/sandbox-test` page that validates the full pipeline — container pool acquire, file sync, code execution, streaming output — without auth, Monaco, or Hocuspocus. This is a test harness page, not a user-facing feature.

**Out of scope:** Auth guards, Monaco editor, Hocuspocus, new socket events, production hardening. This page is a developer validation tool.

</domain>

<decisions>
## Implementation Decisions

### Run Trigger (Language Selector → RunButton)
- **D-01:** The test page reuses `RunButton` as-is (no modifications to Phase 13 code). A language dropdown (`<select>` or shadcn/ui Select) controls which synthetic filename is passed as `activeFile.name`:
  - `Node` → `activeFile.name = 'index.ts'`
  - `Python` → `activeFile.name = 'index.py'`
  - `RunButton`'s extension detection (Phase 13 D-09) derives the correct language automatically.
- **D-02:** The `activeFile.content` field is bound to the textarea value. Changing the textarea content updates the active file state; RunButton picks up the latest content on each click.

### projectId
- **D-03:** The test page uses the hardcoded string `'sandbox-test'` as the `projectId`. The server creates room `project:sandbox-test`. Predictable and greppable — no random IDs, no user input.

### Page Structure
- **D-04:** The `/sandbox-test` route lives at `apps/web/src/app/sandbox-test/page.tsx`. No auth guard — Next.js will not wrap this route in any session check.
- **D-05:** A single client component (`SandboxTestShell`) owns the socket lifecycle (mirrors `EditorShell` from Phase 13 D-01/D-02). Socket created on mount, torn down on unmount, passed as props to `TerminalPanel` and `RunButton`.
- **D-06:** `TerminalPanel` is dynamically imported with `{ ssr: false }` (mirrors Phase 13 D-12 SSR pattern).

### Pre-filled Code Defaults
- **Claude's Discretion:** Pre-populate the textarea with a working example for the selected language on initial load and on language switch:
  - Node: `console.log('hello from iTECify!')`
  - Python: `print('hello from iTECify!')`
  This makes validation immediate without manual typing.

### Production Access
- **Claude's Discretion:** No `NODE_ENV` guard in this phase. The page is accessible in all environments. If a production guard is needed, it can be added as a separate hardening task.

### Timeout Message Display
- **Claude's Discretion:** Timeout errors arrive as `sandbox:error` events with an `error` field. `TerminalPanel` already writes `sandbox:error` content to xterm using red ANSI escape (Phase 13). No additional UI element needed — the terminal displays the timeout message inline.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase 14 Success Criteria (from ROADMAP.md)
1. `/sandbox-test` loads with language selector, file content textarea, Run button, xterm.js terminal — no login required
2. Node.js `console.log('hello')` → output appears in terminal within 2 seconds, status returns to `idle`
3. Python `print('hello')` → same observable behavior
4. Infinite loop script → terminated after 30 seconds with visible timeout message in terminal; page remains usable

### Reusable Phase 13 Components (read before implementing)
- `apps/web/src/components/editor/EditorShell.tsx` — exact socket lifecycle pattern to mirror
- `apps/web/src/components/editor/RunButton.tsx` — reuse as-is; accepts `projectId`, `activeFile`, `socket`
- `apps/web/src/components/editor/TerminalPanel.tsx` — reuse as-is; accepts `projectId`, `socket`

### Socket Contracts
- `packages/shared/src/socket-events.ts` — `ClientToServerEvents`, `ServerToClientEvents`, `SandboxStatus`

### Project Constraints
- `./CLAUDE.md` — Two-port architecture (port 3002 = Socket.io; never 3001); branch conventions
- `apps/web/AGENTS.md` → `apps/web/AGENTS.md` — Read `node_modules/next/dist/docs/` before writing Next.js-specific code

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `apps/web/src/components/editor/EditorShell.tsx` — Direct template. The test page shell is essentially EditorShell with Monaco replaced by a `<textarea>` and a language `<select>`.
- `apps/web/src/components/editor/RunButton.tsx` — No changes needed.
- `apps/web/src/components/editor/TerminalPanel.tsx` — No changes needed.
- `apps/web/src/components/ui/button.tsx` — shadcn/ui Button (New York, Zinc).
- `apps/web/src/lib/utils.ts` — `cn()` for class merging.

### Integration Points
- New route: `apps/web/src/app/sandbox-test/page.tsx` (server component, renders `SandboxTestShell`)
- New component: `apps/web/src/components/editor/SandboxTestShell.tsx` (client component)

### No New Dependencies
- All required packages (`xterm`, `socket.io-client`) are already installed in `apps/web` from Phase 13.

</code_context>

<specifics>
## Specific Decisions

- Synthetic filename approach keeps `RunButton` unmodified — language dropdown controls `activeFile.name` only, RunButton derives language from extension as designed in Phase 13.
- `projectId = 'sandbox-test'` (constant string, not a variable).
- Page is at `/sandbox-test`, no auth wrapper.

</specifics>

<deferred>
## Deferred Ideas

- Production guard (`NODE_ENV === 'production'` → 404 or redirect) — can be added as a hardening task after this phase.
- Multi-file support on the test page — out of scope; single file only.
- Custom projectId field on the test page — over-engineered for a validation harness.

</deferred>

---

*Phase: 14-end-to-end-validation*
*Context gathered: 2026-03-29*
