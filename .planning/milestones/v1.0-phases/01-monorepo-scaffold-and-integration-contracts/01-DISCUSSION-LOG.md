# Phase 1: Discussion Log

**Date:** 2026-03-28
**Areas discussed:** TypeScript strictness, shadcn/ui theme, Server stub depth, Dev startup strategy

---

## TypeScript Strictness

**Q:** What strictness level for tsconfig.base.json?
**Options:** strict: true only / Full strict + extras / Lenient
**Selected:** `strict: true only`
**Notes:** Standard strict bundle. No extra flags. Minimizes friction for parallel dev teams.

---

## shadcn/ui Theme

**Q:** Which shadcn/ui style variant?
**Options:** New York / Default
**Selected:** New York
**Notes:** Denser, sharper — better fit for a dev tool / IDE-like interface.

**Q:** Which base color?
**Options:** Zinc / Slate / Gray / Blue
**Selected:** Zinc
**Notes:** Neutral dark gray, won't compete with Monaco syntax highlighting.

---

## Server Stub Depth

**Q:** What should the Hocuspocus and Express stubs contain?
**Options:** Thin (port + console.log) / Moderate (real imports + CORS stub) / Dense (middleware + 501 stubs)
**Selected:** Thin — port binding + console.log only
**Notes:** Phase 2 and Phase 3 dev teams will add real imports as their first task.

---

## Dev Startup Strategy

**Q:** How should `npm run dev` coordinate Postgres + services?
**Options:** Parallel fire with concurrently / Sequential with wait-on
**Selected:** Parallel fire with concurrently
**Notes:** docker-compose up -d for Postgres, then concurrently for all Node services. Prisma/pg handle connection retries natively.
