# Phase 14: End-to-End Validation - Discussion Log

**Session date:** 2026-03-29
**Areas discussed:** Language selector + Run trigger, Fake projectId strategy

---

## Area 1: Language selector + Run trigger

**Q:** How should the test page trigger code execution?

**Options presented:**
1. Reuse RunButton with synthetic filename *(Recommended)* — language dropdown sets activeFile.name to 'index.ts' or 'index.py'; RunButton's extension detection picks up language
2. Custom run button on the test page — skip RunButton, emit sandbox:run directly
3. Extend RunButton to accept explicit language prop — optional override

**Selected:** Reuse RunButton with synthetic filename

---

## Area 2: Fake projectId strategy

**Q:** What projectId should the test page pass in sandbox:run?

**Options presented:**
1. Hardcoded 'sandbox-test' *(Recommended)* — simple constant, predictable room name
2. Random UUID per mount — avoids collision with multiple test tabs
3. User-editable field — over-engineers the harness

**Selected:** Hardcoded 'sandbox-test'

---

*For human reference only — not consumed by downstream agents.*
