# Phase 15: Shared Contracts and Package Installation - Context

**Gathered:** 2026-03-29
**Status:** Ready for planning

<domain>
## Phase Boundary

Extend shared TypeScript type contracts in `packages/shared/src/` for the AI peer milestone and install all required runtime dependencies. No application logic, no runtime behavior, no UI. Downstream phases (16–19) cannot compile until this phase is complete.

</domain>

<decisions>
## Implementation Decisions

### Package Installation Scope
- **D-01:** All AI peer runtime dependencies go into `packages/ai-peer` — treated as a self-contained package, not split across `apps/server`. Packages to install: `@anthropic-ai/sdk`, `@hocuspocus/provider` (for `HocuspocusProviderWebsocket`), `ws`, `yjs`. Dev deps: `@types/ws`.
- **D-02:** No `ollama` package — user is using Anthropic Max plan only. Ollama provider (AIS-02) is out of scope for this milestone.

### AIModel Union Extension
- **D-03:** Add `'claude-sonnet-4-6'` and `'claude-sonnet-4-20250514'` to the `AIModel` union. Keep `'ollama-local'` in the union for forward compatibility but no provider will implement it this milestone. Remove `'claude-3-5-sonnet'` and `'claude-3-haiku'` only if they have no existing consumers — if they do, keep them.
- **D-04:** Tighten `AISuggestion.model` from `model: string` to `model: AIModel`. The success criteria explicitly requires exhaustive-switch safety on `AIModel` — tightening the field is consistent with that goal. Check for any Dev 1/Dev 2 code that sets `model` as an arbitrary string before changing; if found, those callsites must be updated to use a valid `AIModel` value.

### AISuggestion Extension
- **D-05:** Add `explanation?: string`, `author?: string`, `contextHash?: string` as optional fields to `AISuggestion`. All new fields are optional — no existing consumers break.

### AwarenessState Interface
- **D-06:** Add `AwarenessState` interface to `yjs-schema.ts` with shape `{ name: string; color: string; isAI?: boolean }`. Export from `packages/shared/src/index.ts` alongside existing exports.

### ai:status Socket Event
- **D-07:** Add `projectId: string` as first parameter to `ai:status` in `ServerToClientEvents` — signature becomes `(projectId: string, status: 'thinking' | 'streaming' | 'done' | 'error') => void`. Mirrors `sandbox:status` pattern exactly.
- **D-08:** Update `AISocketEvents` interface to match the updated `ServerToClientEvents` signature for `ai:status`. The duplicate `AISocketEvents` interface may be cleaned up or kept — Claude's discretion.

### ai:suggest Event Signature
- **D-09:** Leave `ai:suggest` client event signature unchanged (`(projectId: string, context: string) => void`). Extension to `{ projectId, prompt, fileKey }` deferred to Phase 17 — no consumers exist yet so the Phase 17 change will be free.

### Claude's Discretion
- Whether to remove `'claude-3-5-sonnet'` and `'claude-3-haiku'` from `AIModel` depends on whether Dev 1/Dev 2 code references them. If no consumers exist, remove to keep the union clean. If consumers exist, keep them.
- Whether to consolidate or remove the `AISocketEvents` interface (it partially duplicates `ServerToClientEvents`/`ClientToServerEvents`).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Shared Package
- `packages/shared/src/yjs-schema.ts` — current `AISuggestion` and `FileNode` definitions; add `AwarenessState` here
- `packages/shared/src/ai-types.ts` — current `AIModel` union and `AIServiceRequest`/`AIServiceResponse`; extend `AIModel` here
- `packages/shared/src/socket-events.ts` — current socket event interfaces; update `ai:status` here
- `packages/shared/src/index.ts` — barrel export; `AwarenessState` must be added here

### AI Peer Package
- `packages/ai-peer/package.json` — currently has only `@itecify/shared` dep; all new packages install here

### Requirements
- `.planning/REQUIREMENTS.md` §CON-01 through CON-04 — exact field names and type shapes for all contract extensions
- `CLAUDE.md` §Y.Doc Structure — canonical YDOC_KEYS reference

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `packages/shared/src/index.ts`: barrel export pattern — new `AwarenessState` export follows the same re-export style
- `packages/shared/src/socket-events.ts`: `sandbox:status` event `(projectId: string, status: SandboxStatus)` — exact pattern to mirror for `ai:status`

### Established Patterns
- All shared types are plain TypeScript interfaces/types — no runtime code, no classes
- Optional fields use `?: T` syntax (consistent with TypeScript strict mode)
- Package deps use `"*"` for workspace packages

### Integration Points
- `packages/ai-peer` will import `@anthropic-ai/sdk`, `@hocuspocus/provider`, `ws`, `yjs` after this phase
- `apps/server` and `apps/web` already depend on `@itecify/shared` — contract changes are immediately visible to both after `npm install`
- TypeScript compilation must pass across all workspaces (`apps/web`, `apps/server`, `packages/shared`, `packages/ai-peer`) as the success gate

</code_context>

<specifics>
## Specific Ideas

- User is on Anthropic Max plan — only `@anthropic-ai/sdk` needed, no Ollama. AIS-02 (OllamaProvider) is out of scope for this milestone.
- Model preference: `claude-sonnet-4-6` is the primary model (matches current Claude Code model).

</specifics>

<deferred>
## Deferred Ideas

- `ai:suggest` signature extension to `(projectId, prompt, fileKey)` — deferred to Phase 17 (no current consumers, free to change later)
- Ollama provider and `ollama` npm package — user is Anthropic-only for this milestone
- `AISocketEvents` interface consolidation — Claude's discretion in planning

</deferred>

---

*Phase: 15-shared-contracts-and-package-installation*
*Context gathered: 2026-03-29*
