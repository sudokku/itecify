# Phase 16: AI Service Layer - Context

**Gathered:** 2026-03-29
**Status:** Ready for planning

<domain>
## Phase Boundary

Build the AI service layer inside `packages/ai-peer`:
- `AnthropicProvider` class — streams tokens via `@anthropic-ai/sdk`, throws typed errors on 429/529
- `AIProviderError` class — typed retryable error signal
- Three prompt templates — `generatePrompt`, `fixPrompt`, `explainPrompt` with 8000-char cap
- `GET /api/ai/status` REST endpoint in `apps/server` via a dedicated `ai.router.ts`

No Ollama. No multi-provider abstraction. No fallback orchestration. Anthropic SDK is the one and only provider.

</domain>

<decisions>
## Implementation Decisions

### Provider Scope
- **D-01:** Anthropic-only. No `AIProvider` interface, no fallback orchestrator, no Ollama implementation. The `AnthropicProvider` class is the complete provider story for this milestone — and all future milestones. Do not build abstraction layers for hypothetical future providers.

### AnthropicProvider Structure
- **D-02:** `export class AnthropicProvider` in `packages/ai-peer/src/providers/anthropic.ts`. Constructor takes `apiKey: string` and creates a private `Anthropic` client instance. Single method: `async *generate(prompt: string, model: AIModel = 'claude-sonnet-4-6'): AsyncGenerator<string>`. No interface, no base class.
- **D-03:** Default model is `'claude-sonnet-4-6'`. The `model` parameter uses the `AIModel` union from `@itecify/shared`.
- **D-04:** The provider sets a system prompt on every call: `'Respond with code only. No markdown fences. No explanation.'` — **exception:** when called via `explainPrompt`, the caller should override or the provider should accept an optional `systemPrompt` param (Claude's discretion on exact mechanism).

### Error Signal
- **D-05:** `export class AIProviderError extends Error` in `packages/ai-peer/src/providers/anthropic.ts` (or a separate `errors.ts` — Claude's discretion). Shape:
  ```ts
  export class AIProviderError extends Error {
    constructor(
      message: string,
      public readonly statusCode: number,
      public readonly retryable: boolean
    ) { super(message); this.name = 'AIProviderError' }
  }
  ```
- **D-06:** On 429 or 529 from the Anthropic API, the generator throws `new AIProviderError('Rate limited', statusCode, true)`. All other API errors throw `new AIProviderError(message, statusCode, false)`.

### Prompt Templates
- **D-07:** Three exported functions in `packages/ai-peer/src/prompts.ts`:
  - `generatePrompt(code: string, request: string): string` — code context + request
  - `fixPrompt(code: string, errorOutput: string): string` — code context + error output
  - `explainPrompt(code: string, selection: string): string` — code context + selection to explain
- **D-08:** Each function truncates its `code` parameter to exactly 8000 characters: `const safeCode = code.slice(0, 8000)`. This is a hard requirement from AIS-03.
- **D-09:** Return type is `string` (plain user message). The `AnthropicProvider` constructs the full messages array internally.
- **D-10:** Tone for `generatePrompt` and `fixPrompt`: code-only output (enforced via system prompt). Tone for `explainPrompt`: natural language explanation.

### Status Endpoint
- **D-11:** `GET /api/ai/status` lives in `apps/server/src/routes/ai.router.ts` (create `routes/` directory). Mounted in `apps/server/src/express.ts` as `app.use('/api/ai', aiRouter)`.
- **D-12:** "Available" for Claude means `ANTHROPIC_API_KEY` is set and non-empty — no live API ping. Response shape:
  ```json
  {
    "providers": {
      "claude": "available"
    }
  }
  ```
  Returns `"unavailable"` if the key is missing/empty. Uses the `AIProviderStatus` type from `@itecify/shared`.

### Package Exports
- **D-13:** `packages/ai-peer/src/index.ts` exports: `AnthropicProvider`, `AIProviderError`, `generatePrompt`, `fixPrompt`, `explainPrompt`. These are the public API consumed by Phase 17.

### Claude's Discretion
- Whether `AIProviderError` lives in `providers/anthropic.ts` or a separate `errors.ts`
- Exact mechanism for `explainPrompt` tone override (optional `systemPrompt` param on `generate()`, or separate method, or baked into `explainPrompt` return value)
- Whether to create a `packages/ai-peer/src/providers/` subdirectory or keep `anthropic.ts` flat in `src/`

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### AI Peer Package
- `packages/ai-peer/src/index.ts` — current stub (empty); this phase fills it
- `packages/ai-peer/package.json` — `@anthropic-ai/sdk` already installed

### Shared Types
- `packages/shared/src/ai-types.ts` — `AIModel` union (`'claude-sonnet-4-6' | 'claude-sonnet-4-20250514' | 'ollama-local'`), `AIProviderStatus`
- `packages/shared/src/index.ts` — barrel exports

### Express Server
- `apps/server/src/express.ts` — Express app setup; add `app.use('/api/ai', aiRouter)` here

### Requirements
- `.planning/REQUIREMENTS.md` §AIS-01 through AIS-04 — exact success criteria for all four requirements
- Phase 15 CONTEXT.md — `D-01` through `D-09` (contract decisions that are now locked)

</canonical_refs>

<specifics>
## Specific Decisions

- Anthropic Max plan only — no Ollama, no multi-provider abstraction, ever
- `claude-sonnet-4-6` is the default model (matches current Claude Code)
- Prompt templates return plain strings, not messages arrays
- Status check is key-present only (no API ping)
- Typed error class with `retryable` boolean — not a plain Error

</specifics>

<deferred>
## Deferred Ideas

- Ollama provider — explicitly out of scope for this milestone and all future milestones per user decision
- Multi-provider interface / fallback orchestration — not needed (Anthropic-only)
- Live API ping for status — deferred indefinitely (key check is sufficient)
- `ai:suggest` socket event — Phase 17 concern

</deferred>

---

*Phase: 16-ai-service-layer*
*Context gathered: 2026-03-29*
