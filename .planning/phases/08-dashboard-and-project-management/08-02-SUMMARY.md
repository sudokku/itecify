---
phase: 08-dashboard-and-project-management
plan: 02
subsystem: ui
tags: [nextjs, editor, navigation, clipboard, toast, lucide]

# Dependency graph
requires:
  - phase: 07-collaborative-editor-file-system-and-presence
    provides: EditorShell top bar structure with PresenceBar, sidebar toggle, connection status
provides:
  - Editor top bar home button linking to /dashboard
  - Editor top bar copy-link button that copies window.location.href to clipboard with toast confirmation
affects: [dashboard, editor-navigation]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - buttonVariants + cn for styling Next.js Link as a button (base-ui Button has no asChild support)

key-files:
  created: []
  modified:
    - apps/web/src/components/editor/EditorShell.tsx

key-decisions:
  - "buttonVariants + cn used to style Next.js Link as ghost/icon button — base-ui ButtonPrimitive has no asChild prop unlike shadcn Slot pattern"

patterns-established:
  - "Link-as-button pattern: import buttonVariants from button.tsx, apply via cn(buttonVariants({ variant, size })) on Next.js Link"

requirements-completed: [PROJ-04, PROJ-05]

# Metrics
duration: 1min
completed: 2026-03-29
---

# Phase 8 Plan 02: Editor Header Navigation Summary

**Home button (ghost icon, links to /dashboard) and copy-link button (ghost sm, clipboard + toast) added to EditorShell top bar using buttonVariants styling pattern**

## Performance

- **Duration:** ~1 min
- **Started:** 2026-03-29T06:07:30Z
- **Completed:** 2026-03-29T06:08:30Z
- **Tasks:** 1
- **Files modified:** 1

## Accomplishments
- Home icon button added to left side of editor top bar (before sidebar toggle), linking to /dashboard with aria-label "Back to dashboard"
- Copy-link button added to right side of editor top bar (after PresenceBar), copies window.location.href to clipboard with toast.success('Link copied')
- All existing EditorShell functionality preserved: sidebar toggle, connection status, PresenceBar, FileTree, TabBar, CollaborativeEditor, right panel

## Task Commits

Each task was committed atomically:

1. **Task 1: Add home button and copy-link button to EditorShell top bar** - `053671c` (feat)

**Plan metadata:** (docs commit — see below)

## Files Created/Modified
- `apps/web/src/components/editor/EditorShell.tsx` - Added Home icon Link button and copy-link Button to top bar, added `buttonVariants` + `cn` imports for Link styling

## Decisions Made
- Used `buttonVariants + cn` to style the Next.js `Link` component as a ghost/icon button. The project's `Button` component is built on `@base-ui/react/button` (not shadcn/Radix Slot), which does not expose an `asChild` prop — so the standard shadcn `asChild` pattern is unavailable. Applying `buttonVariants` classes directly to `Link` achieves identical visual output.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Replaced asChild prop with buttonVariants styling**
- **Found during:** Task 1 (Add home button and copy-link button)
- **Issue:** Plan specified `asChild` on `<Button>` but the project's Button uses `@base-ui/react/button` which has no `asChild` prop — TypeScript error TS2322
- **Fix:** Imported `buttonVariants` from `@/components/ui/button` and `cn` from `@/lib/utils`, applied `cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'h-8 w-8')` directly on the Next.js `Link` element
- **Files modified:** `apps/web/src/components/editor/EditorShell.tsx`
- **Verification:** `npx tsc --noEmit` — zero errors
- **Committed in:** `053671c` (Task 1 commit)

---

**Total deviations:** 1 auto-fixed (1 bug/type error)
**Impact on plan:** Fix necessary for TypeScript correctness; visual output identical to plan spec. No scope creep.

## Issues Encountered
- `@base-ui/react/button` lacks `asChild` support unlike standard shadcn/ui Radix-based Button — resolved via `buttonVariants` pattern.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Editor header now has back-navigation to dashboard and share-via-link capability
- Ready for Phase 8 Plan 03+ (dashboard page, project management features)
- No blockers

---
*Phase: 08-dashboard-and-project-management*
*Completed: 2026-03-29*
