# Phase 16: AI Service Layer - Research

**Researched:** 2026-03-29
**Domain:** Anthropic SDK streaming, AsyncGenerator patterns, Express router, TypeScript error classes
**Confidence:** HIGH

## Summary

Phase 16 builds the foundational AI service layer inside `packages/ai-peer`. The scope is deliberately narrow: one provider (`AnthropicProvider`), one typed error class (`AIProviderError`), three prompt template functions, and one Express REST endpoint. All architectural decisions were locked in the CONTEXT.md discussion — there is no Ollama, no fallback orchestrator, and no multi-provider abstraction.

The Anthropic SDK v0.80.0 is already installed in `packages/ai-peer`. The SDK's `messages.stream()` method returns a `MessageStream` (an `AsyncIterable<MessageStreamEvent>`) — the generator must iterate over that stream and yield only the text delta strings from `content_block_delta` events. Error handling maps to the SDK's `RateLimitError` (status 429) and `InternalServerError` (status >= 500, including 529) classes, which are caught and re-thrown as `AIProviderError`.

The Express server in `apps/server/src/express.ts` is a clean insertion point — a `routes/` directory does not yet exist and must be created. The `AIProviderStatus` type (`'available' | 'unavailable' | 'fallback'`) is already exported from `@itecify/shared/src/ai-types.ts`. The status endpoint only needs to check whether `ANTHROPIC_API_KEY` is set — no live API ping.

**Primary recommendation:** Use `client.messages.stream()` (not `messages.create({ stream: true })`) — it provides the high-level `MessageStream` with event types already parsed, which makes extracting text deltas straightforward. Catch `RateLimitError` and `InternalServerError` from `@anthropic-ai/sdk` and map them to `AIProviderError`.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Anthropic-only. No `AIProvider` interface, no fallback orchestrator, no Ollama implementation. The `AnthropicProvider` class is the complete provider story for this milestone — and all future milestones. Do not build abstraction layers for hypothetical future providers.
- **D-02:** `export class AnthropicProvider` in `packages/ai-peer/src/providers/anthropic.ts`. Constructor takes `apiKey: string` and creates a private `Anthropic` client instance. Single method: `async *generate(prompt: string, model: AIModel = 'claude-sonnet-4-6'): AsyncGenerator<string>`. No interface, no base class.
- **D-03:** Default model is `'claude-sonnet-4-6'`. The `model` parameter uses the `AIModel` union from `@itecify/shared`.
- **D-04:** The provider sets a system prompt on every call: `'Respond with code only. No markdown fences. No explanation.'` — **exception:** when called via `explainPrompt`, the caller should override or the provider should accept an optional `systemPrompt` param (Claude's discretion on exact mechanism).
- **D-05:** `export class AIProviderError extends Error` with shape: `constructor(message: string, public readonly statusCode: number, public readonly retryable: boolean)`. Sets `this.name = 'AIProviderError'`.
- **D-06:** On 429 or 529 from the Anthropic API, the generator throws `new AIProviderError('Rate limited', statusCode, true)`. All other API errors throw `new AIProviderError(message, statusCode, false)`.
- **D-07:** Three exported functions in `packages/ai-peer/src/prompts.ts`: `generatePrompt(code, request)`, `fixPrompt(code, errorOutput)`, `explainPrompt(code, selection)`.
- **D-08:** Each function truncates `code` to exactly 8000 characters: `const safeCode = code.slice(0, 8000)`.
- **D-09:** Return type is `string` (plain user message). The `AnthropicProvider` constructs the full messages array internally.
- **D-10:** Tone for `generatePrompt`/`fixPrompt`: code-only output (enforced via system prompt). Tone for `explainPrompt`: natural language explanation.
- **D-11:** `GET /api/ai/status` in `apps/server/src/routes/ai.router.ts`, mounted as `app.use('/api/ai', aiRouter)` in `apps/server/src/express.ts`.
- **D-12:** "Available" for Claude = `ANTHROPIC_API_KEY` set and non-empty — no live API ping. Response shape: `{ "providers": { "claude": "available" | "unavailable" } }`. Uses `AIProviderStatus` type from `@itecify/shared`.
- **D-13:** `packages/ai-peer/src/index.ts` exports: `AnthropicProvider`, `AIProviderError`, `generatePrompt`, `fixPrompt`, `explainPrompt`.

### Claude's Discretion
- Whether `AIProviderError` lives in `providers/anthropic.ts` or a separate `errors.ts`
- Exact mechanism for `explainPrompt` tone override (optional `systemPrompt` param on `generate()`, or separate method, or baked into `explainPrompt` return value)
- Whether to create a `packages/ai-peer/src/providers/` subdirectory or keep `anthropic.ts` flat in `src/`

### Deferred Ideas (OUT OF SCOPE)
- Ollama provider — explicitly out of scope for this milestone and all future milestones per user decision
- Multi-provider interface / fallback orchestration — not needed (Anthropic-only)
- Live API ping for status — deferred indefinitely (key check is sufficient)
- `ai:suggest` socket event — Phase 17 concern
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| AIS-01 | `AnthropicProvider.generate()` returns `AsyncGenerator<string>` via `messages.stream()`, with 429/529 mapped to `AIProviderError(retryable: true)` | SDK streaming pattern verified from installed source; error class hierarchy confirmed |
| AIS-02 | `OllamaProvider.generate()` with pre-flight availability probe — **OVERRIDDEN BY D-01**: No Ollama; AIS-02 is satisfied by the `AIProviderStatus` response shape from the status endpoint confirming Anthropic availability only | CONTEXT.md D-01 explicitly removes Ollama; status endpoint covers observable behavior |
| AIS-03 | Three prompt templates with 8000-char truncation of `code` parameter | Pure string manipulation — no library dependencies |
| AIS-04 | `GET /api/ai/status` returning JSON with provider availability | Express router pattern, `AIProviderStatus` type already in shared package |
</phase_requirements>

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@anthropic-ai/sdk` | 0.80.0 (installed) | Anthropic Messages API with streaming | Official SDK; already in ai-peer package.json |
| `express` | existing in apps/server | REST routing for `/api/ai/status` | Already the server framework |
| `@itecify/shared` | `*` (workspace) | `AIModel`, `AIProviderStatus` types | Project contract package |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| TypeScript `AsyncGenerator` | built-in | Wraps `MessageStream` iteration into token-string generator | For callers who need a simple `for await` interface |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `client.messages.stream()` | `client.messages.create({ stream: true })` | `stream()` provides `MessageStream` with named events; `create()` with streaming returns raw `Stream<RawMessageStreamEvent>` requiring manual SSE parsing |

**Installation:** No new installs required. All dependencies are already present.

**Version verification:** `@anthropic-ai/sdk` version confirmed at 0.80.0 via `npm view @anthropic-ai/sdk version` on this machine.

## Architecture Patterns

### Recommended Project Structure
```
packages/ai-peer/src/
├── providers/
│   └── anthropic.ts     # AnthropicProvider class + AIProviderError class (or errors.ts alongside)
├── prompts.ts           # generatePrompt, fixPrompt, explainPrompt
└── index.ts             # barrel: re-export all public API

apps/server/src/
├── routes/
│   └── ai.router.ts     # GET /api/ai/status Express Router
└── express.ts           # add app.use('/api/ai', aiRouter) import
```

### Pattern 1: Streaming AsyncGenerator wrapping MessageStream

**What:** `client.messages.stream()` returns a `MessageStream<null>` which is `AsyncIterable<MessageStreamEvent>`. The generator wraps this, yields text deltas, and catches SDK errors.

**When to use:** Any time the caller needs `for await (const token of provider.generate(prompt)) { ... }`.

**Example:**
```typescript
// Source: packages/ai-peer/src/providers/anthropic.ts (to be created)
// SDK pattern from node_modules/@anthropic-ai/sdk/src/lib/MessageStream.ts
import Anthropic, { RateLimitError, InternalServerError } from '@anthropic-ai/sdk'
import type { AIModel } from '@itecify/shared'
import { AIProviderError } from './errors'

export class AnthropicProvider {
  private client: Anthropic

  constructor(apiKey: string) {
    this.client = new Anthropic({ apiKey })
  }

  async *generate(
    prompt: string,
    model: AIModel = 'claude-sonnet-4-6',
    systemPrompt = 'Respond with code only. No markdown fences. No explanation.',
  ): AsyncGenerator<string> {
    const stream = this.client.messages.stream({
      model,
      max_tokens: 4096,
      system: systemPrompt,
      messages: [{ role: 'user', content: prompt }],
    })

    try {
      for await (const event of stream) {
        if (
          event.type === 'content_block_delta' &&
          event.delta.type === 'text_delta'
        ) {
          yield event.delta.text
        }
      }
    } catch (err) {
      if (err instanceof RateLimitError) {
        throw new AIProviderError('Rate limited', 429, true)
      }
      if (err instanceof InternalServerError && err.status === 529) {
        throw new AIProviderError('API overloaded', 529, true)
      }
      if (err instanceof InternalServerError) {
        throw new AIProviderError(err.message, err.status ?? 500, false)
      }
      throw err
    }
  }
}
```

### Pattern 2: Prompt template functions

**What:** Pure functions that build the user-message string. Truncation is a hard precondition, not optional.

**Example:**
```typescript
// Source: packages/ai-peer/src/prompts.ts (to be created)
export function generatePrompt(code: string, request: string): string {
  const safeCode = code.slice(0, 8000)
  return `Code:\n${safeCode}\n\nRequest: ${request}`
}

export function fixPrompt(code: string, errorOutput: string): string {
  const safeCode = code.slice(0, 8000)
  return `Code:\n${safeCode}\n\nError output:\n${errorOutput}\n\nFix the code.`
}

export function explainPrompt(code: string, selection: string): string {
  const safeCode = code.slice(0, 8000)
  return `Code:\n${safeCode}\n\nExplain this selection:\n${selection}`
}
```

### Pattern 3: Express Router for status endpoint

**What:** Router module exported as default, mounted in express.ts. Checks env var presence only.

**Example:**
```typescript
// Source: apps/server/src/routes/ai.router.ts (to be created)
import { Router } from 'express'
import type { AIProviderStatus } from '@itecify/shared'

const aiRouter = Router()

aiRouter.get('/status', (_req, res) => {
  const claudeStatus: AIProviderStatus =
    process.env.ANTHROPIC_API_KEY?.trim() ? 'available' : 'unavailable'
  res.json({ providers: { claude: claudeStatus } })
})

export { aiRouter }
```

```typescript
// Addition to apps/server/src/express.ts (after existing app.use(express.json()))
import { aiRouter } from './routes/ai.router'
// ...
app.use('/api/ai', aiRouter)
```

### Anti-Patterns to Avoid

- **Using `messages.create({ stream: true })` without the `stream()` helper:** Returns raw `Stream<RawMessageStreamEvent>` which requires manual parsing of `content_block_delta` events. The `stream()` helper on `Messages` already does this.
- **Catching errors outside the generator:** `try/catch` inside the async generator is required to convert SDK errors to `AIProviderError` before the caller sees them. If the catch is in the caller, `AIProviderError` type is never thrown from the generator.
- **Using `instanceof` checks on the raw Error object:** The SDK exports `RateLimitError` (status 429) and `InternalServerError` (status >= 500). Status 529 is a subtype of `InternalServerError` — must check `err.status === 529` separately.
- **Importing from apps/server inside packages/ai-peer:** `AnthropicProvider` is in the `ai-peer` package. The Express route is in `apps/server`. These are separate concerns; no cross-dependency allowed.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| SSE parsing for Anthropic streaming | Custom SSE decoder | `client.messages.stream()` from `@anthropic-ai/sdk` | SDK handles `message_start`, `content_block_delta`, `message_stop`, error events, abort, and reconnect |
| HTTP status-to-error mapping | Manual status checks | `RateLimitError`, `InternalServerError` from SDK | SDK already maps all 4xx/5xx responses to typed error subclasses |
| Token-by-token extraction | Manual JSON parsing of raw SSE | `MessageStreamEvent` type + `event.delta.type === 'text_delta'` | Type-safe discriminated union already defined in SDK |

**Key insight:** The Anthropic SDK's `MessageStream` encapsulates all SSE complexity. The generator only needs to filter for text delta events.

## Common Pitfalls

### Pitfall 1: 529 not caught by `instanceof RateLimitError`

**What goes wrong:** Developer checks `err instanceof RateLimitError` first, but 529 ("Overloaded") is not a rate-limit status — it falls under `InternalServerError`. The 529 case is never caught as retryable.

**Why it happens:** `RateLimitError` extends `APIError<429, Headers>`. Status 529 is an `InternalServerError` (which catches all `>= 500`). These are separate SDK classes.

**How to avoid:** Check `err instanceof RateLimitError` for 429, then check `err instanceof InternalServerError && err.status === 529` separately for the overloaded case. Both should produce `retryable: true`.

**Warning signs:** Integration test for 529 passes back a non-retryable error, or an unhandled rejection appears for 529 responses.

### Pitfall 2: Generator does not close the stream on break

**What goes wrong:** Caller does `break` from the `for await` loop (e.g., after receiving enough tokens). The underlying HTTP connection remains open until timeout.

**Why it happens:** The `MessageStream` manages an `AbortController`. If the caller breaks without calling `stream.controller.abort()`, the connection leaks.

**How to avoid:** The SDK's `Stream` implementation (verified in source) calls `controller.abort()` in the `finally` block when `done` is false — meaning the generator exiting abnormally (via break or throw) will auto-abort. This is handled correctly when wrapping with `for await (const event of stream)`.

**Warning signs:** Network tab shows long-lived pending requests to `api.anthropic.com`.

### Pitfall 3: `moduleResolution` mismatch between ai-peer and server

**What goes wrong:** `packages/ai-peer/tsconfig.json` extends `tsconfig.base.json` which uses `"moduleResolution": "bundler"`. The server uses `"moduleResolution": "node"`. Importing `@itecify/ai-peer` from the server could fail if the package uses bundler-only import paths.

**Why it happens:** The `ai-peer` package uses `"main": "./src/index.ts"` (source-direct, no build step). The server imports it via workspace link.

**How to avoid:** The `main` field in `packages/ai-peer/package.json` already points to `./src/index.ts`, which is consistent with the live-types pattern used in this monorepo (Phase 1 decision). The server's `moduleResolution: node` will resolve the `main` field correctly. No action needed, but verify with `tsc --noEmit` after adding the import.

### Pitfall 4: `systemPrompt` override mechanism for `explainPrompt`

**What goes wrong:** `explainPrompt` returns a code-explanation request but `generate()` always injects the default system prompt (`'Respond with code only...'`), which conflicts with the natural-language intent.

**Why it happens:** D-04 sets a default system prompt but carves out an exception for `explainPrompt`. The exact mechanism is left to Claude's discretion.

**How to avoid:** Add an optional `systemPrompt` parameter to `generate()` (see Pattern 1 above). Callers using `explainPrompt` pass a natural-language system prompt (or empty string). This is the cleanest approach — no separate method, no change to prompt return values.

### Pitfall 5: `routes/` directory does not exist in apps/server/src

**What goes wrong:** Importing `./routes/ai.router` in `express.ts` fails at runtime with `Cannot find module`.

**Why it happens:** The `routes/` subdirectory was never created — `apps/server/src/` only contains flat files (verified via `ls`).

**How to avoid:** Create `apps/server/src/routes/` before writing `ai.router.ts`. This is a Wave 0 prerequisite step.

## Code Examples

### SDK error class hierarchy (from installed source)
```typescript
// Source: node_modules/@anthropic-ai/sdk/src/core/error.ts
export class RateLimitError extends APIError<429, Headers> {}
export class InternalServerError extends APIError<number, Headers> {}
// All APIError subclasses have: .status (number), .headers (Headers), .message (string)
```

### MessageStream event types relevant to token extraction
```typescript
// Source: node_modules/@anthropic-ai/sdk/src/lib/MessageStream.ts
// The iterable yields MessageStreamEvent — discriminated by .type
// For text tokens:
//   event.type === 'content_block_delta'
//   event.delta.type === 'text_delta'
//   event.delta.text  ← the token string to yield
```

### AIProviderStatus type (from @itecify/shared, verified)
```typescript
// Source: packages/shared/src/ai-types.ts
export type AIProviderStatus = 'available' | 'unavailable' | 'fallback'
// Use 'available' | 'unavailable' only — 'fallback' is not used in this phase
```

### AIModel type (from @itecify/shared, verified)
```typescript
// Source: packages/shared/src/ai-types.ts
export type AIModel = 'claude-sonnet-4-6' | 'claude-sonnet-4-20250514' | 'ollama-local'
// Default is 'claude-sonnet-4-6' per D-03
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `messages.create({ stream: true })` | `messages.stream()` helper | SDK ~0.20+ | `stream()` returns `MessageStream` with typed events; `create()` still works but requires raw parsing |
| Anthropic SDK errors via `.statusCode` | Typed error subclasses (`RateLimitError`, `InternalServerError`) | SDK ~0.10+ | Import named error classes, use `instanceof` instead of checking numeric codes on base `Error` |

**Deprecated/outdated:**
- `client.messages.create({ stream: true })` still works but `client.messages.stream()` is the preferred ergonomic API per SDK docs.

## Open Questions

1. **`max_tokens` for `generate()`**
   - What we know: The SDK requires `max_tokens` on every request.
   - What's unclear: No value was specified in CONTEXT.md decisions.
   - Recommendation: Use `4096` as a reasonable default. D-02 specifies the method signature but not `max_tokens`. Implement as a parameter with a default of `4096` or hard-code 4096 — Phase 17 callers can override if needed.

2. **Whether `explainPrompt` callers know to pass a custom `systemPrompt`**
   - What we know: D-04 says the provider should accept an optional `systemPrompt` param.
   - What's unclear: Phase 17 (AIPeer) will be the first consumer — it must know to pass a different system prompt for explain calls.
   - Recommendation: Document the optional `systemPrompt` param clearly in the source and in the index.ts export comment. Phase 17 research will catch this.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| `@anthropic-ai/sdk` | AIS-01, AIS-04 | Yes | 0.80.0 (npm) | — |
| `ANTHROPIC_API_KEY` env var | AIS-04 status endpoint | Set in .env (assumed) | — | Endpoint returns `'unavailable'` — no crash |
| Node.js 22 | All runtime | Yes | 22 LTS (.nvmrc) | — |
| TypeScript 6.x | All compilation | Yes | ^6.0.2 in ai-peer devDeps | — |

**Missing dependencies with no fallback:** None.

**Missing dependencies with fallback:**
- `ANTHROPIC_API_KEY` unset: Status endpoint returns `'unavailable'` — this is the designed fallback, not an error.

## Project Constraints (from CLAUDE.md)

The following directives from `CLAUDE.md` are binding on this phase:

- **Monorepo structure:** All AI peer code goes in `packages/ai-peer/src/`. All Express routes go in `apps/server/src/`. No cross-contamination.
- **Port 3002 is Express:** The `/api/ai/status` endpoint is on port 3002 (Express), not 3001 (Hocuspocus). The router is added to the Express app only.
- **Shared types in `packages/shared/src/`:** `AIModel` and `AIProviderStatus` are already there. Do not redeclare them in `ai-peer`.
- **TypeScript strict mode, ES2022 target:** All new code must pass `tsc --noEmit` with `strict: true`.
- **Auth.js v5 `AUTH_*` prefix convention:** Not directly relevant to this phase, but serves as a reminder that env vars follow established naming conventions (`ANTHROPIC_API_KEY` is the standard name from Anthropic docs).
- **`@itecify/shared` imports:** Import as `@itecify/shared`, not via relative path.
- **No Turborepo/Nx:** All package scripts use vanilla npm workspaces. No build orchestration beyond what's in `package.json`.

## Sources

### Primary (HIGH confidence)
- `node_modules/@anthropic-ai/sdk/src/resources/messages/messages.ts` — `stream()` method signature and `create()` overloads verified directly from installed 0.80.0 source
- `node_modules/@anthropic-ai/sdk/src/core/error.ts` — `RateLimitError` (429), `InternalServerError` (number >= 500) class definitions verified from source
- `node_modules/@anthropic-ai/sdk/src/lib/MessageStream.ts` — `MessageStreamEvents` interface, `AsyncIterable<MessageStreamEvent>` implementation verified from source
- `packages/shared/src/ai-types.ts` — `AIModel`, `AIProviderStatus` types verified in project source
- `apps/server/src/express.ts` — Existing mount pattern for `app.use(...)` verified in project source
- `packages/ai-peer/package.json` — `@anthropic-ai/sdk: ^0.80.0` dependency and `"main": "./src/index.ts"` verified
- `apps/server/tsconfig.json` — `moduleResolution: node`, `module: CommonJS` confirmed for server

### Secondary (MEDIUM confidence)
- `CLAUDE.md` — Project conventions for monorepo structure, port assignments, package naming
- `.planning/phases/16-ai-service-layer/16-CONTEXT.md` — All locked decisions (D-01 through D-13) — the primary authority for this phase

### Tertiary (LOW confidence)
- None — all findings verified from project source or installed SDK.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all packages verified from installed node_modules and package.json
- Architecture: HIGH — SDK streaming API verified from source; Express router pattern is trivial
- Pitfalls: HIGH — error class hierarchy verified from SDK source; 529-vs-429 distinction confirmed
- Prompt templates: HIGH — pure string manipulation, no external dependencies

**Research date:** 2026-03-29
**Valid until:** 2026-04-29 (SDK is stable; `@anthropic-ai/sdk` 0.80.0 is the installed version and won't change mid-phase)
