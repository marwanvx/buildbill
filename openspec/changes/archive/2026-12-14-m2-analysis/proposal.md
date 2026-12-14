# m2-analysis

## Why
m1 collects every deployment of a window and says how many have billing data, but still prints no money. The users in
archive/RESEARCH.md lost $440-$1,553 to builds from branches, coding agents and bigger build machines they never chose;
m2 turns the collected data into the numbers that show which of those happened, with totals that reconcile.

## What Changes
- Each build's billed CPU time (`duration.cpuTimeForBilling`, as the Vercel CLI inspect command reads it) and its cost
  at the one cited price ($0.0035 per CPU minute), in integer CPU milliseconds and micro-dollars.
- The window's total CPU minutes and cost, printed next to the coverage line, labelled an estimate before included
  usage or credits.
- Breakdowns by branch, author, actor kind (human, bot, coding agent, unknown), project, target and build machine; every
  breakdown sums to the same total, and a build whose attribute is missing sits in an "unavailable" row.
- Waste signals: billed builds that failed or were canceled, and billed preview builds superseded on their branch before
  they were ready.
- Machine switches: per project, each change of build machine (type or cores) with the first build that used it and
  whether Vercel selected it (elastic).
- Plain-text terminal output for all of the above (top 5 rows per breakdown); m3 replaces the layout.

## Capabilities

### New Capabilities
- `build-cost`: billed CPU and cost per build, the price constant, the window total and its coverage.
- `cost-breakdown`: groupings by branch, author, actor kind, project, target and machine; actor rules; reconciliation.
- `waste-signals`: failed or canceled billed builds, superseded preview builds, and machine switches per project.

### Modified Capabilities
None: the m1 coverage line stays as specified; m2 prints its totals after it.

## Impact
- Code: src/model (CpuMs, MicroUsd, Build, Actor), src/analysis (cost, groupings, signals), src/vercel (list items keep
  attribution fields, detail keeps billing, state and machine), src/cli (output), fixtures.
- Oracle sources (docs/ORACLE.md): Vercel CLI inspect (`cpuTimeForBilling`, golden 720,000 ms = 12 CPU minutes),
  get-build-machine-resource-config (machine fields); OpenAPI `GET /v7/deployments` items (`name`, `projectId`,
  `target`, `source`, `creator.*`, `attribution.gitUser.*`, `gitSource.ref`, `gitSource.type`) and
  `GET /v13/deployments/{idOrUrl}` (`readyState`, `ready`); the pricing reference (price constant).
- No new runtime dependency.

## Out of scope
`--json`, tables, colors, fix suggestions and the share card (m3); per-project machine settings (`GET /v9/projects`),
plan-included usage and credits; team slug lookup; caching between runs; git `meta` keys (undocumented in the pinned
spec, so uncitable).
