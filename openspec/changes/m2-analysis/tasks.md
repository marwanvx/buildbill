# Tasks

## 1. Build records and cost
- [x] 1.1 Register and parse the attribution fields (list: `name`, `projectId`, `target`, `source`, `creator.type`, `creator.username`, `creator.githubLogin`, `attribution.gitUser.login`, `attribution.gitUser.type`, `gitSource.type`, `gitSource.ref`; detail: `readyState`, `ready`) in src/vercel/fields.ts and the boundary schemas (lenient: wrong types become unavailable); the detail fetch returns one Build per counted deployment (src/model) and coverage is derived from them; new list/detail fixtures from the OpenAPI schemas, each naming its source; verify `pnpm contract` (and its failure on a planted `deployments.nope`), test/drift.test.ts over the new fields, and the existing cli/deployments tests unchanged.
- [x] 1.2 `CpuMs`, `MicroUsd`, the price constant (pricing URL, checked 2026-12-14) and `microUsd()`; golden 720,000 ms → 12.0 CPU minutes → 42,000 µ$ ($0.04); fast-check: integer, non-negative, monotonic, half-up; verify `pnpm vitest run test/cost.test.ts`.
- [ ] 1.3 Refactor check (duplicated helpers, stringly-typed values, missing domain types, knip clean); verify `pnpm ci:all`.

## 2. Analysis
- [x] 2.1 Six breakdowns with "unavailable" rows, top-5 + "N more" ordering and reconciliation (`ReconciliationError`); fast-check over random/missing/wrong-typed fields proves every breakdown sums to the total; verify `pnpm vitest run test/breakdown.test.ts`.
- [x] 2.2 Actor kind rules in spec order; coding-agent login table with one public source URL per login (researched, nothing unsourced); verify the Dependabot, Cursor agent and No attribution scenarios in test/actor.test.ts.
- [x] 2.3 Failed/canceled and superseded signals; verify their scenarios in test/signals.test.ts.
- [x] 2.4 Machine switches per project; verify the Elastic move and Same machine scenarios in test/signals.test.ts.
- [ ] 2.5 Refactor check; verify `pnpm ci:all`.

## 3. Output and docs
- [ ] 3.1 Terminal output after the coverage line: total, six breakdowns with totals, waste signals, machine switches, the estimate label and price; "no billing data" case; inline snapshots in test/cli.test.ts; extend test/canary.test.ts to the new output; 1,000-deployment run under fake timers stays under the m1 budget; verify the build-cost Window total scenarios and `pnpm vitest run test/cli.test.ts test/canary.test.ts`.
- [ ] 3.2 docs/ARCHITECTURE.md (modules src/model and src/analysis now in code, domain concepts moved from planned), docs/ORACLE.md rows for the new fields, `--help` text, CONTRIBUTING/AGENTS rows; refactor check; verify `pnpm ci:all`.

## Workflow follow-up
- Archive m2-analysis once every verification passes on CI and the docs match the code.
