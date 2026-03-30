# AI Peer — Current State (as of 2026-03-30)

## Status
Full pipeline is **working**. All layers connect and stream correctly.
Current blocker is **OpenRouter free-tier rate limits** — transient, not a code issue.

## What Works
- `AIPeer.connect()` — WebSocket → Hocuspocus → auth → `onSynced` → ready ✓
- `streamSuggestion()` — writes initial Y.Doc entry, calls OpenRouter, streams tokens ✓
- Y.Doc updates broadcast via Hocuspocus → browser observer fires → chat bubble updates ✓
- Errors are caught and written to Y.Doc with friendly messages → shown in chat bubble ✓
- Abort (`cancelStream`) works via AbortController ✓

## Current Rate Limit Situation
OpenRouter free tier has two separate limits:

| Limit | Behavior | Reset |
|-------|----------|-------|
| OpenRouter account (`@ratelimit/too-many-requests`) | Hits when many requests fired quickly | ~1 minute |
| Upstream provider (Venice) per-model | `model:free is temporarily rate-limited upstream` | Hours, unpredictable |

**Workaround:** Use `openrouter/free` (the default) — it auto-routes to whichever upstream has capacity. Wait ~1 min between bursts of requests.

## Key Files
| File | Role |
|------|------|
| `packages/ai-peer/src/AIPeer.ts` | `connect()`, `streamSuggestion()`, `cancelStream()`, `friendlyErrorMessage()` |
| `packages/ai-peer/src/providers/openrouter.ts` | OpenAI-SDK wrapper pointing at `https://openrouter.ai/api/v1` |
| `packages/ai-peer/src/PeerManager.ts` | `getOrCreate()`, `getExisting()`, idle-timeout cleanup |
| `apps/server/src/ai-socket.ts` | `triggerSuggestion()` (fire-and-forget), `ai:abort` handler |
| `apps/server/src/routes/ai.router.ts` | POST `/api/ai/suggest` (extracts `model` from body), GET `/api/ai/status` |
| `apps/server/src/express.ts` | CORS, dotenv, route wiring, service JWT generation |
| `apps/server/src/hocuspocus.ts` | JWT auth (`onAuthenticate`), room seeding |
| `apps/web/src/components/editor/AIPanelTabs.tsx` | Thin wrapper — renders ChatSidebar directly (no tabs) |
| `apps/web/src/components/editor/ChatSidebar.tsx` | Chat UI, Y.Map observer, submit/abort |
| `apps/web/src/components/editor/ModelSelector.tsx` | Dropdown, 30s status polling |
| `apps/web/src/lib/ai/useAIStore.ts` | Zustand: `selectedModel`, `chatMessages` |

## Architecture
```
Browser POST /api/ai/suggest  { projectId, prompt, fileKey, model }
  → Express ai.router.ts → triggerSuggestion() (fire-and-forget)
    → PeerManager.getOrCreate(projectId)
      → AIPeer.connect()
          new HocuspocusProvider({ url: ws://localhost:3001, token: serviceJwt })
          onSynced({ state }) → resolve(peer) when state=true
    → peer.streamSuggestion(suggestionId, prompt, fileKey, model)
      → OpenRouterProvider.generate(prompt, model)
          openai SDK → POST https://openrouter.ai/api/v1/chat/completions (stream)
          yields tokens as AsyncGenerator<string>
      → each token: ydoc.transact() → suggestionsMap.set({ code: accumulated })
          → Hocuspocus broadcasts Y.js update to all browser clients
              → ChatSidebar Y.Map observer fires → updateMessage()
      → on complete: suggestionsMap.set({ status: 'done' })
      → on error: suggestionsMap.set({ code: friendlyErrorMessage(err), status: 'done' })
```

## Provider Config
- **SDK:** `openai` package with `baseURL: https://openrouter.ai/api/v1`
- **Env var:** `OPENROUTER_API_KEY` in root `.env`
- **Headers sent:** `HTTP-Referer: https://itecify.dev`, `X-Title: iTECify`
- **AbortSignal:** passed as second argument to `stream()` options — `{ signal }` ✓

## Available Models (free tier)
| Selector label | Model ID |
|---|---|
| Auto (best available free) — **default** | `openrouter/free` |
| Qwen3 Coder 480B | `qwen/qwen3-coder:free` |
| Hermes 3 405B | `nousresearch/hermes-3-llama-3.1-405b:free` |
| Llama 3.3 70B | `meta-llama/llama-3.3-70b-instruct:free` |

## Environment
- All secrets in root `.env` (single source of truth)
- `OPENROUTER_API_KEY` — OpenRouter key (get at openrouter.ai/keys, no credit card)
- `AUTH_SECRET` — used to sign service JWT for Hocuspocus auth
- Both `express.ts` and `hocuspocus.ts` load root `.env` via dotenv

## Fixed Bugs (this session)
| Bug | Fix |
|-----|-----|
| `HocuspocusProviderWebsocket` never attached — `onSynced` never fired | Replaced split construction with `HocuspocusProvider({ url })` directly |
| `signal` passed in request body instead of options arg — abort broken | Moved to second arg: `stream(body, { signal })` |
| Anthropic free tier — zero API usage, billing gate | Replaced `@anthropic-ai/sdk` with `openai` SDK pointing at OpenRouter |
| `onSynced` fired for both sync and unsync — resolved too early | Added `if (!state) return` guard |
| Chat bubble empty on error — catch block wrote `code: ''` | Catch block now writes `friendlyErrorMessage(err)` to Y.Doc |
| Tabs UI — Chat and Suggestions were separate tabs | Removed tabs, `AIPanelTabs` now renders `ChatSidebar` directly |
| `model` selection ignored — always used hardcoded default | Wired `model` from POST body through `triggerSuggestion` → `streamSuggestion` → `generate()` |
