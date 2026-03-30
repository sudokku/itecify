# AI Peer Streaming — Debug Handoff

## Current Status
Phase 18 UAT in progress. AI panel UI works, Express server runs, Hocuspocus runs.
Chat submission reaches the server but **streaming never starts** — the Anthropic API
is never called.

## Root Cause (Confirmed)
`AIPeer.connect()` times out after 10s. Hocuspocus **never logs a Connect entry for
the AI service** — meaning the WebSocket from the Express process never reaches
port 3001, even though the browser connects to the same port fine.

This is a **WebSocket connectivity issue at the Node.js layer**, not a Hocuspocus
auth or protocol issue.

## Error in Express Logs
```
[ai-socket] triggerSuggestion error for <projectId>: Error: AIPeer connection timeout
for room <projectId> — is Hocuspocus running on port 3001?
```

## Fixes Already Committed (branch: feat-ai)
| Commit | Fix |
|--------|-----|
| `06e7ea5` | express.ts loads root .env via dotenv (AUTH_SECRET fix) |
| `35bc060` | CORS middleware added to Express HTTP routes |
| `d76dae0` | Empty fileKey allowed in /api/ai/suggest; ChatSidebar throws on non-2xx |
| `8d4cca0` | AIPeer: 10s timeout, working abort via AbortController, _destroyed race fix, getExisting() for abort handler |

## What Needs Investigation Next

### Step 1 — Verify Node.js can reach Hocuspocus WebSocket
Run from terminal while `npm run dev` is active:
```bash
node -e "
const { WebSocket } = require('ws');
const ws = new WebSocket('ws://localhost:3001');
ws.on('open', () => { console.log('CONNECTED'); ws.close(); });
ws.on('error', (e) => console.error('ERROR:', e.message));
setTimeout(() => { console.log('TIMEOUT'); ws.close(); }, 5000);
"
```
- If **CONNECTED** → WebSocket works, issue is in HocuspocusProvider config
- If **ERROR** or **TIMEOUT** → deeper network/binding issue

### Step 2 — Check onSynced receives state:true
`onSynced` in @hocuspocus/provider v3.4.4 fires with `{ state: boolean }` for BOTH
synced and unsynced transitions. Our handler ignores `state`. Fix:

In `packages/ai-peer/src/AIPeer.ts` line ~55, change:
```typescript
onSynced() {
  settle(() => {
    ...
    resolve(new AIPeer(...))
  })
},
```
to:
```typescript
onSynced({ state }: { state: boolean }) {
  if (!state) return  // not yet synced
  settle(() => {
    ...
    resolve(new AIPeer(...))
  })
},
```
(May not be the cause since we never see a Connect log, but fix it anyway.)

### Step 3 — Check ws package vs Node 22 built-in WebSocket
`packages/ai-peer/src/AIPeer.ts` imports `WebSocket` from `ws` package:
```typescript
import { WebSocket } from 'ws'
```
Node 22 has a built-in `WebSocket` globally. Try switching to:
```typescript
// Remove the import, use globalThis.WebSocket directly:
const wsProvider = new HocuspocusProviderWebsocket({
  url: `ws://localhost:${PORTS.HOCUSPOCUS}`,
  // Remove WebSocketPolyfill entirely — Node 22 has native WebSocket
})
```
OR try with the built-in:
```typescript
// No import needed
const wsProvider = new HocuspocusProviderWebsocket({
  url: `ws://localhost:${PORTS.HOCUSPOCUS}`,
  WebSocketPolyfill: globalThis.WebSocket,
})
```

### Step 4 — Check how the browser's Hocuspocus hook connects (for comparison)
```
apps/web/src/hooks/useYjsProvider.ts  (or similar)
```
Compare the HocuspocusProvider options used there vs what AIPeer uses.

### Step 5 — Check HocuspocusProviderWebsocket connect option
In v3.x, `HocuspocusProviderWebsocket` may not auto-connect. Try:
```typescript
const wsProvider = new HocuspocusProviderWebsocket({
  url: `ws://localhost:${PORTS.HOCUSPOCUS}`,
  WebSocketPolyfill: WebSocket as unknown as typeof globalThis.WebSocket,
  connect: true,  // explicit
})
```

## Key Files
| File | Role |
|------|------|
| `packages/ai-peer/src/AIPeer.ts` | connect(), streamSuggestion(), cancelStream() |
| `packages/ai-peer/src/providers/anthropic.ts` | Anthropic SDK wrapper with AbortSignal |
| `packages/ai-peer/src/PeerManager.ts` | getOrCreate(), getExisting() |
| `apps/server/src/ai-socket.ts` | triggerSuggestion(), ai:abort handler |
| `apps/server/src/express.ts` | CORS, dotenv, route wiring |
| `apps/server/src/hocuspocus.ts` | JWT auth, onAuthenticate |
| `apps/web/src/components/editor/ChatSidebar.tsx` | Chat UI, Y.Map observer |
| `apps/web/src/components/editor/SuggestionPanel.tsx` | Suggestion cards |
| `apps/web/src/components/editor/ModelSelector.tsx` | 30s status polling |
| `apps/web/src/lib/ai/useAIStore.ts` | Zustand: selectedModel, chatMessages |

## Architecture
```
Browser POST /api/ai/suggest
  → Express ai.router.ts → triggerSuggestion() (fire-and-forget)
    → PeerManager.getOrCreate(projectId)
      → AIPeer.connect() ← HANGS HERE (WebSocket to ws://localhost:3001)
        → HocuspocusProvider onSynced → AIPeer instance ready
    → peer.streamSuggestion(suggestionId, prompt, fileKey)
      → AnthropicProvider.generate() → tokens stream
      → each token: ydoc.transact() → suggestionsMap.set()
        → Hocuspocus broadcasts Y.js update to browser
          → ChatSidebar Y.Map observer fires → updateMessage()
```

## UAT Status (18-UAT.md)
- Test 1 (AI Panel tabs): PASS
- Test 2 (Model selector): PASS
- Test 3 (Chat submission): BLOCKED — streaming never starts
- Tests 4-7: BLOCKED by same root cause

## Environment
- All secrets in root `.env` (single source of truth)
- `apps/server/.env` deleted
- Both `express.ts` and `hocuspocus.ts` load root `.env` via dotenv
- `AUTH_SECRET` and `ANTHROPIC_API_KEY` confirmed present in root `.env`
- Models show green dots (status endpoint works, ANTHROPIC_API_KEY loaded correctly)
