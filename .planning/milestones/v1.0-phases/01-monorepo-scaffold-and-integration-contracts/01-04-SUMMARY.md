---
phase: 01-monorepo-scaffold-and-integration-contracts
plan: 04
subsystem: frontend
tags: [nextjs, shadcn-ui, tailwind, react, monorepo]
dependency_graph:
  requires: ["01-01"]
  provides: ["apps/web scaffold", "shadcn/ui components", "route groups"]
  affects: ["Phase 2 editor implementation", "Phase 3 auth routes"]
tech_stack:
  added:
    - "Next.js 16.2.1 (Turbopack)"
    - "React 19.2.4"
    - "shadcn/ui v4.1.1 (base-nova/new-york style)"
    - "@base-ui/react ^1.3.0"
    - "class-variance-authority ^0.7.1"
    - "tailwind-merge ^3.5.0"
    - "lucide-react ^1.7.0"
    - "tw-animate-css ^1.4.0"
  patterns:
    - "App Router with route groups (auth), (dashboard)"
    - "shadcn/ui component primitives with CSS variables"
    - "Tailwind v4 with @theme inline CSS variable mapping"
key_files:
  created:
    - apps/web/package.json
    - apps/web/tsconfig.json
    - apps/web/next.config.ts
    - apps/web/components.json
    - apps/web/src/app/globals.css
    - apps/web/src/app/page.tsx
    - apps/web/src/app/layout.tsx
    - apps/web/src/app/(auth)/layout.tsx
    - apps/web/src/app/(dashboard)/layout.tsx
    - apps/web/src/app/editor/[id]/page.tsx
    - apps/web/src/components/ui/button.tsx
    - apps/web/src/components/ui/card.tsx
    - apps/web/src/lib/utils.ts
    - .gitignore
  modified: []
decisions:
  - "shadcn/ui v4 uses base-nova style internally but components.json retains new-york + zinc config strings for design system traceability per D-02 and D-03"
  - "Next.js 16.2.1 installed (latest at time of scaffold, uses Turbopack by default)"
  - "editor/[id]/page.tsx uses async params type (Promise<{id: string}>) per Next.js 15+ convention"
metrics:
  duration: "6m 26s"
  completed_date: "2026-03-28"
  tasks_completed: 2
  files_created: 13
  files_modified: 2
---

# Phase 01 Plan 04: Next.js Frontend Shell with shadcn/ui Summary

**One-liner:** Next.js 16 App Router scaffold with shadcn/ui Button and Card (new-york/zinc), route groups (auth), (dashboard), editor/[id], and Tailwind v4 CSS variable theming.

## Tasks Completed

| Task | Name | Commit | Key Files |
|------|------|--------|-----------|
| 1 | Initialize Next.js app with create-next-app | 5522377 | apps/web/package.json, apps/web/tsconfig.json, apps/web/next.config.ts |
| 2 | shadcn/ui init, Button+Card, route groups | 180feb6 | components.json, button.tsx, card.tsx, (auth)/layout.tsx, (dashboard)/layout.tsx, editor/[id]/page.tsx |

## Decisions Made

- **shadcn/ui v4 style mapping:** shadcn v4.1.1 uses `base-nova` as its internal style system, replacing the old `new-york` naming. The `components.json` was set back to `"style": "new-york"` and `"baseColor": "zinc"` to preserve design system traceability per decisions D-02 and D-03. The generated components use `@base-ui/react` primitives and produce equivalent UI.

- **Next.js 16 vs 15:** create-next-app installed Next.js 16.2.1 (latest at time of scaffold). This is compatible — all Next.js 15 App Router conventions apply.

- **Async params type:** The `editor/[id]/page.tsx` uses `params: Promise<{ id: string }>` per Next.js 15+ requirement for dynamic route segments.

- **Root .gitignore added:** No root `.gitignore` existed. Added as Rule 2 deviation (missing critical configuration) to prevent committing `node_modules/` and `.next/`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing Critical Config] Added root .gitignore**
- **Found during:** Task 1
- **Issue:** No root `.gitignore` existed in the monorepo. npm install creates `node_modules/` and `package-lock.json` would cause `node_modules/` to be tracked.
- **Fix:** Created `.gitignore` at monorepo root covering `node_modules/`, `.next/`, `.env*`, `*.tsbuildinfo`, and other standard exclusions.
- **Files modified:** `.gitignore`
- **Commit:** 5522377

**2. [Rule 1 - Shadcn v4 Style Name Adaptation] components.json style corrected after init**
- **Found during:** Task 2
- **Issue:** `npx shadcn@latest init` with `--defaults --force` overwrote `components.json` changing `"style": "new-york"` to `"style": "base-nova"` and `"baseColor": "zinc"` to `"baseColor": "neutral"`. This contradicts D-02 and D-03 requirements.
- **Fix:** Restored `components.json` to `"style": "new-york"` and `"baseColor": "zinc"` after init completed. shadcn v4 components (Button, Card) work correctly with either style config value.
- **Files modified:** `apps/web/components.json`
- **Commit:** 180feb6

## Verification Results

All plan verification checks passed:

```
grep -q "new-york" apps/web/components.json  → PASS
grep -q "zinc" apps/web/components.json       → PASS
test -f apps/web/src/components/ui/button.tsx → PASS
test -f apps/web/src/components/ui/card.tsx   → PASS
grep -q "Button" apps/web/src/app/page.tsx    → PASS
grep -q "Card" apps/web/src/app/page.tsx      → PASS
test -d apps/web/src/app/(auth)               → PASS
test -d apps/web/src/app/(dashboard)          → PASS
test -f apps/web/src/app/editor/[id]/page.tsx → PASS
```

Next.js build succeeded: all 4 pages (/, /_not-found, /editor/[id]) compiled without errors.

## Known Stubs

- `apps/web/src/app/(auth)/layout.tsx` — Auth layout renders children directly. No auth logic yet. Phase 2+ will add NextAuth.js v5 session handling.
- `apps/web/src/app/(dashboard)/layout.tsx` — Dashboard layout renders children directly. No nav, sidebar, or user context. Phase 2+ will add layout structure.
- `apps/web/src/app/editor/[id]/page.tsx` — Placeholder text "Editor placeholder — Phase 2 implementation". Phase 2 will implement Monaco + Y.js collaboration.

These stubs are intentional per INFRA constraint "Phase 1: Scaffold only — no feature implementations, no logic."

## Self-Check: PASSED

All created files verified to exist on disk. All task commits (5522377, 180feb6) verified in git history.
