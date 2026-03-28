---
status: partial
phase: 09-sandbox-images-and-socket-contracts
source: [09-VERIFICATION.md]
started: 2026-03-29T00:00:00.000Z
updated: 2026-03-29T00:00:00.000Z
---

## Current Test

[awaiting human testing]

## Tests

### 1. Docker image build and container smoke test
expected: Both images build successfully and tools are accessible inside the containers
result: [pending]

Commands to run from a Docker-capable environment:
```bash
npm run build:sandbox-images
docker run --rm itecify/node-sandbox bash -c "tsc --version && tsx --version && nodemon --version"
docker run --rm itecify/python-sandbox bash -c "ipython --version && black --version && ruff --version && python3 -c 'import numpy, requests; print(\"ok\")'"
npm ls tar-stream 2>/dev/null | grep -v '2\.' | grep tar-stream  # should return no output
```

## Summary

total: 1
passed: 0
issues: 0
pending: 1
skipped: 0
blocked: 0

## Gaps
