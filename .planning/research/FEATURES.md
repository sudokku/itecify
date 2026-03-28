# Feature Research

**Domain:** Real-time collaborative AI-powered coding sandbox
**Researched:** 2026-03-28
**Confidence:** MEDIUM-HIGH (platform feature sets verified via official docs and current articles; AI-as-peer pattern is novel and has no direct competitor analogue)

---

## Feature Landscape

### Table Stakes (Users Expect These)

Features users assume exist. Missing these = product feels incomplete. Verified across CodeSandbox, Replit, StackBlitz, GitHub Codespaces, and Gitpod.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Multi-file editor with syntax highlighting | Every modern IDE has this; bare minimum for a code platform | LOW | Monaco provides this out of the box for JS/TS/HTML/CSS; other languages need language workers |
| File tree / project navigator | Users navigate multi-file projects; absent = disorienting | LOW | Y.js `fileTree` Y.Array already planned in schema |
| Real-time co-editing with visible cursors | Replit, CodeSandbox, StackBlitz all offer this; users expect "Google Docs for code" | HIGH | Implemented via y-monaco + Y.js awareness; core of the platform |
| User presence indicators (avatars, cursor labels) | Immediately shows who is in the session; missing = feels broken for a collaborative tool | MEDIUM | Y.js awareness protocol provides this; needs UI layer |
| Integrated terminal | Replit, CodeSandbox, StackBlitz, Codespaces all include a terminal; absence = major gap | MEDIUM | xterm.js + Docker exec via Socket.io; already planned |
| Live code execution / run button | The "sandbox" promise requires execution; without it the tool is just an editor | HIGH | dockerode + Express event server; already planned |
| Output / console panel | Users need to see stdout/stderr; not having it = broken execution loop | LOW | Piped from Docker exec to xterm.js |
| Authentication / user accounts | Required for persistence, projects, sessions | MEDIUM | NextAuth.js v5 + GitHub OAuth already planned |
| Project persistence | Work must survive page refresh; ephemeral state is a dealbreaker | MEDIUM | Hocuspocus SQLite persistence + PostgreSQL for user/project data |
| Shareable session link | Link-based invite is the standard across all competitors (CodeSandbox, Replit) | LOW | URL contains project/session ID; needs route + auth check |
| Permission model (owner vs. viewer vs. editor) | Without basic permissions, any authenticated user could mutate any project | MEDIUM | Hocuspocus room-level auth + database-backed roles |
| Keyboard shortcuts and editor ergonomics | Developers expect Cmd+S, Cmd+Z, bracket matching, etc. | LOW | Monaco provides most shortcuts; y-monaco does not break undo |
| Multiple language support | At minimum JS/TS/Python/Bash; language-specific execution via container image | MEDIUM | Docker images handle runtime; Monaco workers handle highlighting |

### Differentiators (Competitive Advantage)

Features that set iTECify apart from CodeSandbox/Replit/Codespaces. Aligned with the core value: "AI participates as a first-class collaborator."

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| AI as Y.js peer (writes directly to shared doc) | No competitor does this. Replit Agent runs asynchronously; Cursor is single-user. iTECify's AI edits the same Y.Doc as humans in real time — its cursor is visible, its changes conflict-resolve naturally | HIGH | ai-peer package writes to `files` Y.Map and `ai-suggestions` Y.Map; requires Hocuspocus token auth for the AI actor |
| AI suggestion map visible to all collaborators | AI inserts structured suggestions into `ai-suggestions` Y.Map; every peer sees the AI's intent, not just its output | MEDIUM | Differentiates from sidebar chat (Copilot) — the AI's reasoning is collaborative state |
| Local AI fallback (Ollama) | Develop and collaborate without API keys or latency; reduces cost in dev; privacy-sensitive teams | MEDIUM | Ollama local model as fallback to Anthropic Claude API; already in architecture |
| Sandboxed execution with hard resource limits | 256MB/0.5 CPU/100 PIDs/30s timeout per container; prevents runaway processes from affecting other sessions | MEDIUM | dockerode cgroup constraints; most competitors (Replit free tier) are less transparent about limits |
| Three-role parallel development (human + human + human + AI all writing simultaneously) | Designed from scratch for parallel team workflows, not bolted-on multiplayer. Three devs + AI peer is the intended primary use case | HIGH | Integration contracts in `packages/shared/` are the coordination mechanism |
| Two-service architecture for clean protocol separation | Hocuspocus CRDT channel isolated from Socket.io event bus means collaboration state is never mixed with execution events | MEDIUM | Architectural differentiator; reduces latency jitter on CRDT sync |
| Structured AI chat integrated into shared Y.Doc | AI chat responses are stored in `ai-suggestions` as structured data (AISuggestion type), not plain text blobs — they can be accepted, rejected, or built upon by any collaborator | MEDIUM | Requires defined AISuggestion schema + UI components |

### Anti-Features (Commonly Requested, Often Problematic)

Features to explicitly NOT build in v1. Each has a "what to do instead."

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Full Git integration (commit, branch, PR, merge) | Every developer uses Git; seems like an obvious addition | Git UI in a collaborative editor is a complex product in itself (see CodeSandbox deprecating repo imports April 2026). Adds auth surface, conflict UX, and branch-awareness complexity that will sink v1 scope | Treat the project as a Git-ignorant sandbox in v1. Export-to-zip or copy-paste is sufficient. Add Git in v2 if validated. |
| Built-in deployment / hosting | Replit, StackBlitz, and CodeSandbox all offer one-click deploy | Requires infrastructure, CDN, DNS, TLS management, and billing integration. None of this is iTECify's core value | Provide a terminal; let users run `npm run deploy` to Vercel/Netlify themselves |
| Language Server Protocol (LSP) / IntelliSense for all languages | Developers want full autocomplete and go-to-definition | LSP requires a per-language backend server (heavy), complex WebSocket proxy, and adds significant operational complexity. Monaco's built-in TS/JS support covers the most common case | Ship Monaco with built-in TS/JS workers. Flag LSP as v2 once collaboration is stable. |
| Video / voice calling in-platform | Remote teams want to talk while coding | This is a solved problem (Zoom, Meet, Discord). Building in-platform video adds WebRTC infrastructure, UX burden, and a compliance surface with no competitive advantage | Recommend users open a parallel call in their preferred tool; focus on async presence features instead |
| Marketplace / plugin ecosystem | Power users want extensibility | Plugin systems require API stability, documentation, sandboxing plugins, and community management — all premature at v1 | Keep the editor opinionated. Add plugin hooks as extension points only after the core is stable. |
| Multi-repo / monorepo management UI | Power teams have complex project structures | Managing multiple repos requires VCS integration (see Git anti-feature above) and complex workspace switching. Adds onboarding complexity | One project = one sandbox. Monorepo structure can be represented in a single file tree. |
| Real-time voice transcription / AI meeting notes | AI feature that seems synergistic | Out of scope for a coding tool; requires audio processing, STT infrastructure, and introduces privacy concerns | Not applicable; focus AI on code assistance only |
| Mobile / tablet editor | Broad device support | Monaco Editor is not designed for mobile; touch-based code editing is a poor UX. Engineering effort for negligible benefit | Explicitly desktop-first. Add a read-only mobile view in v2 if usage data supports it. |

---

## Feature Dependencies

```
[Authentication / User Accounts]
    └──requires──> [Project Persistence]
                       └──requires──> [Hocuspocus SQLite + PostgreSQL]

[Real-time Co-editing]
    └──requires──> [Authentication / User Accounts]
    └──requires──> [Y.js + Hocuspocus server (port 3001)]
                       └──requires──> [Monaco Editor with y-monaco binding]

[User Presence (cursors, avatars)]
    └──requires──> [Real-time Co-editing]  (Y.js awareness rides the same WebSocket)

[Integrated Terminal]
    └──requires──> [Sandboxed Docker Execution]
                       └──requires──> [dockerode + container image]
    └──requires──> [Socket.io event server (port 3002)]

[Live Code Execution / Run Button]
    └──requires──> [Sandboxed Docker Execution]
    └──requires──> [Integrated Terminal]  (output goes to xterm.js)

[Shareable Session Link]
    └──requires──> [Authentication / User Accounts]
    └──requires──> [Permission Model]

[AI as Y.js Peer]
    └──requires──> [Real-time Co-editing]  (AI writes to same Y.Doc)
    └──requires──> [Hocuspocus token auth for AI actor]
    └──requires──> [ai-suggestions Y.Map schema]
    └──enhances──> [User Presence]  (AI has its own "cursor" / identity)

[Structured AI Chat Panel]
    └──requires──> [AI as Y.js Peer]
    └──requires──> [ai-suggestions Y.Map]
    └──requires──> [AISuggestion schema in packages/shared]

[Multiple Language Support (execution)]
    └──requires──> [Sandboxed Docker Execution]  (runtime = container image)

[Local AI Fallback (Ollama)]
    └──requires──> [AI as Y.js Peer]
    └──conflicts──> [Anthropic Claude API]  (mutually exclusive at runtime; fallback logic needed)
```

### Dependency Notes

- **Real-time co-editing requires authentication:** Hocuspocus rooms must be keyed to authenticated sessions to prevent anonymous writes.
- **AI as Y.js peer requires Hocuspocus token auth:** The AI actor must authenticate to the Hocuspocus server as a named peer, or presence/conflict attribution breaks.
- **Terminal requires both Docker and Socket.io:** Docker provides the process; Socket.io streams stdin/stdout. Either alone is insufficient.
- **LSP (deferred) conflicts with the current Monaco architecture:** Adding LSP requires a WebSocket proxy per language server — this would add a third port or multiplexing logic that conflicts with the two-port architecture decision.

---

## MVP Definition

### Launch With (v1)

Minimum viable product to validate the AI-as-peer collaborative sandbox concept.

- [ ] Multi-file editor (Monaco) with Y.js co-editing — real-time sync is the product promise
- [ ] User presence: cursors + avatar labels for all connected peers (including AI actor)
- [ ] Integrated terminal with Docker execution — without running code the sandbox is useless
- [ ] AI peer writing directly to shared Y.Doc — this is the key differentiator; must be in v1
- [ ] AI suggestions panel showing `ai-suggestions` Y.Map content with accept/dismiss UI
- [ ] Authentication (GitHub OAuth) + project persistence
- [ ] Shareable session link with basic permission model (owner/editor/viewer)
- [ ] File tree navigation (create, rename, delete files)
- [ ] TS/JS syntax highlighting + basic autocomplete (Monaco built-in workers)

### Add After Validation (v1.x)

Features to add once core collaboration + AI peer loop is proven.

- [ ] Multi-language execution support (Python, Go images) — add when users ask for it
- [ ] AI chat history persistence — once AI usage patterns are understood
- [ ] Session recording / playback — high-value for learning contexts; needs schema design
- [ ] Improved permission granularity (per-file or per-folder) — add if team use cases require it
- [ ] Export project as ZIP — low-complexity escape hatch users will want

### Future Consideration (v2+)

Features to defer until product-market fit is established.

- [ ] Git integration (commit, branch, PR) — validate sandbox value first; Git adds VCS complexity
- [ ] Language Server Protocol for IntelliSense on non-TS/JS languages — high cost, niche need until v1 is validated
- [ ] One-click deployment — requires hosting infrastructure; only worth it with proven retention
- [ ] Plugin / extension API — premature without a stable core API surface
- [ ] Mobile read-only view — wait for usage data showing mobile access attempts

---

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Real-time co-editing (Y.js + Monaco) | HIGH | HIGH | P1 |
| User presence (cursors, avatars) | HIGH | LOW | P1 |
| Integrated terminal + Docker execution | HIGH | HIGH | P1 |
| Authentication + project persistence | HIGH | MEDIUM | P1 |
| AI as Y.js peer (writes to shared Y.Doc) | HIGH | HIGH | P1 |
| AI suggestions panel | HIGH | MEDIUM | P1 |
| File tree management | HIGH | LOW | P1 |
| Shareable session link + permissions | MEDIUM | MEDIUM | P1 |
| TS/JS syntax highlighting (built-in) | HIGH | LOW | P1 |
| Multi-language Docker execution | MEDIUM | MEDIUM | P2 |
| AI chat history persistence | MEDIUM | LOW | P2 |
| Session export (ZIP) | LOW | LOW | P2 |
| LSP / IntelliSense (non-TS/JS) | MEDIUM | HIGH | P3 |
| Git integration | HIGH | HIGH | P3 |
| One-click deployment | MEDIUM | HIGH | P3 |

**Priority key:**
- P1: Must have for launch
- P2: Should have, add when possible
- P3: Nice to have, future consideration

---

## Competitor Feature Analysis

| Feature | CodeSandbox | Replit | StackBlitz | iTECify Approach |
|---------|-------------|--------|------------|------------------|
| Real-time co-editing | Yes (URL-share, branch-based) | Yes (Multiplayer, up to 4 users) | Yes (Multiplayer mode) | Yes — Y.js CRDT (not OT); no user cap enforced at layer |
| User presence / cursors | Yes (avatar follow) | Yes (live cursors, visible per editor) | Yes | Yes — Y.js awareness; AI has its own presence identity |
| Integrated terminal | Yes (collaborative terminals) | Yes (full shell access) | Partial (WebContainers node only) | Yes — xterm.js + dockerode |
| Code execution | Firecracker microVM | Linux container per Repl | WebContainers (browser-native, Node only) | Docker container per project (256MB/0.5CPU hard limits) |
| AI assistance | Yes (Together AI, acquired 2024) | Yes (Agent 4, sidebar + autonomous) | Limited | AI writes directly to Y.Doc as a peer — not sidebar |
| AI as document peer | No (sidebar / agent runs separately) | No (Agent runs async, not a doc peer) | No | YES — core differentiator |
| Git integration | Yes (repo-based workflow; deprecating April 2026) | Yes | Yes (GitHub-linked) | No (v1 anti-feature; deferred) |
| Deployment / hosting | Yes | Yes (built-in hosting) | Yes (Netlify/etc integrations) | No (v1 anti-feature; terminal escape hatch) |
| LSP / IntelliSense | Partial | Partial | Yes (TS/JS via WebContainers) | TS/JS built-in via Monaco workers; full LSP deferred to v2 |
| Offline support | No | No | Yes (WebContainers, browser-native) | No (server-side Docker required) |
| Sandbox resource limits | Configurable (microVM specs) | Container-based, opaque limits | Browser tab memory limits | Hard-coded: 256MB RAM, 0.5 CPU, 100 PIDs, 30s exec, 15min idle |
| Local AI fallback | No | No | No | Yes — Ollama as offline/dev fallback |

---

## Sources

- [CodeSandbox — Collaborate and Share](https://codesandbox.io/docs/learn/repositories/collaborate-share) — official docs, accessed 2026-03-28
- [CodeSandbox — Redefining Code Collaboration](https://codesandbox.io/blog/redefining-code-collaboration) — blog post on microVM architecture
- [Replit — Collaboration page](https://replit.com/collaboration) — official feature listing, accessed 2026-03-28
- [StackBlitz — WebContainers introduction](https://blog.stackblitz.com/posts/introducing-webcontainers/) — official blog
- [Northflank — CodeSandbox alternatives 2026](https://northflank.com/blog/codesandbox-alternatives) — competitor landscape
- [DigitalOcean — Replit alternatives 2026](https://www.digitalocean.com/resources/articles/replit-alternatives) — feature comparison
- [HackerNoon — CRDTs vs Operational Transform](https://hackernoon.com/crdts-vs-operational-transformation-a-practical-guide-to-real-time-collaboration) — architecture validation
- [Docker Docs — Resource Constraints](https://docs.docker.com/engine/containers/resource_constraints/) — sandbox limit implementation details
- [Northflank — How to sandbox AI agents 2026](https://northflank.com/blog/how-to-sandbox-ai-agents) — sandboxed container patterns
- [Medium — Building Real-Time Collaboration Features: What SaaS Teams Need to Know in 2025](https://medium.com/@sachhsoft/building-real-time-collaboration-features-what-saas-teams-need-to-know-in-2025-d61a9b678cf5) — table stakes confirmation

---
*Feature research for: iTECify — real-time collaborative AI-powered coding sandbox*
*Researched: 2026-03-28*
