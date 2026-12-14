# Architecture

## Modules (dependencies point downwards only)
```
src/cli          argument parsing, output selection (terminal, --json, --card), exit codes
  src/report     terminal table, JSON report, fix suggestions, share card (PNG)
    src/analysis pure functions: cost per build, groupings, ghost-build and machine-switch detection, reconciliation
      src/model  domain types (below); no I/O
  src/vercel     the only module with network or disk I/O: auth discovery, read-only GET client, pagination,
                 retry on 429, zod schemas, field registry (fields.ts)
```

## Domain concepts (add a concept here before using it in two places)
- **Deployment**: one Vercel deployment as parsed at the boundary; billing fields optional.
- **CpuMs** (branded number): billed build CPU milliseconds. **MicroUsd** (branded integer): money.
- **BuildCharge**: a deployment's billed CPU and cost, or `unavailable` with a reason.
- **Actor**: who triggered a build: human, bot, coding agent, or unknown (rules from git metadata only).
- **GhostBuild**: a billed build that produced nothing anyone used (definition in the m2 spec).
- **MachineSwitch**: a change of build machine type for a project over time (elastic moves included).
- **Coverage**: builds with billing data / builds in the window.

## Dependencies
Rule: latest stable only, each for a capability we use, Node built-ins first. `pnpm outdated` fails CI when anything
is behind; Dependabot opens weekly PRs. Versions and dates checked on the npm registry 2026-12-13; m0 task 1.4
replaces this table with the installed lockfile versions.

| Package | Version (released) | Capability we use | Instead of |
|---|---|---|---|
| typescript | 7.0.2 (2026-12) | native compiler: `tsc --noEmit` fast enough for the per-edit hook | TS 5.x (slow typecheck) |
| tsdown | 0.23.10 (2026-12-10) | one-file ESM CLI bundle with shebang; runs publint itself (`publint` option; attw is off: bin-only package fails it with "Package has no types") | tsup + separate publint/attw; create-ts-fast (its author now points to create-tsdown) |
| vitest | 5.1.2 (2026-11/12) | tests, inline snapshots of CLI output, `expectTypeOf` type tests (@vitest/coverage-v8 only once coverage is configured) | Jest |
| @biomejs/biome | 2.6.11 (2026-12-12) | lint + format in one binary, fast enough for the per-edit hook | ESLint + Prettier |
| zod | 4.6.7 (2026-12-12) | boundary schemas that keep unknown keys (`z.looseObject`) and infer types: no hand-written guards | valibot (smaller, but zod 4 `zod/mini` closes the gap) |
| fast-check | 4.11.0 (2026-11-21) | property tests: random field drift, money and reconciliation invariants | hand-picked cases only |
| msw | 3.0.10 (2026-12) | intercepts global fetch in tests; `onUnhandledRequest: 'error'` proves no real network | a local http server |
| publint | 0.3.25 | package.json vs build output check, run by tsdown | manual `npm pack` inspection |
| knip | 6.56.0 (2026-12-13; 6.55.0 installed until pnpm's release-age gate admits it) | finds unused files, exports and dependencies (keeps agent leftovers out) | manual review |
| satori or @takumi-rs/core | 0.65.0 / 2.23.2 (2026-12) | share card PNG (m3; pick by a render test) | @resvg/resvg-js (no release since 2024-03) |

Node built-ins used instead of packages: `util.parseArgs` (flags; no commander), `util.styleText` (colors; no
picocolors, last release 2024-10), global `fetch` + `AbortSignal.timeout` (no ofetch/undici), a 5-line promise pool (no p-limit).
Not used: @vercel/sdk for billing fields (its OpenAPI-based response validation may drop them; m0 task 2.4 proves it).
