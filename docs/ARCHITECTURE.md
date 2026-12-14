# Architecture

## Modules (dependencies point downwards only)
```
src/cli          main.ts: flags (parseArgs), exit codes, the one-screen output; window.ts: --since/--until as UTC days; index.ts: process wiring
  src/report     planned (m2/m3): terminal table, JSON report, fix suggestions, share card (PNG)
    src/analysis actor.ts (actor kind, coding-agent login table), breakdown.ts (six breakdowns, reconciliation), signals.ts (failed/canceled and superseded builds, machine switches), text.ts in code (m2): pure functions over Build[]; no I/O
      src/model  money.ts and build.ts in code (m2): domain types for the concepts below; no I/O, imports nothing from src/vercel
  src/vercel     the only module with network or disk I/O (the files below)
```
src/vercel files:
- `auth.ts`: token discovery (VERCEL_TOKEN, then the Vercel CLI's auth.json or OS keyring) and the saved `currentTeam` from config.json.
- `client.ts`: read-only GET client with the Vercel CLI's retry rules (5xx and network errors retried, Retry-After honoured, other 4xx and timeouts not) and team scope (`teamId` or `slug` on every request); `VercelApiError` carries only method, path and status.
- `deployments.ts`: the paginated `/v7/deployments` list, filtered to the window; entries without a readable uid or createdAt count as unreadable; each kept entry carries only the registered attribution fields (a wrong-typed one is undefined).
- `deployment.ts`: `/v13/deployments/{uid}` billing, state and machine fields; `fetchBuilds` (four detail requests in flight) returns one `Build` per listed deployment, in order.
- `user.ts`: `/v2/user` for the default team. `fields.ts`: the field registry. `lenient.ts`: zod fields that turn wrong types into "unavailable".

## Domain concepts (add a concept here before using it in two places)
In code now:
- **Deployment** (`ListedDeployment`, `DeploymentBilling`): a list entry (uid, createdAt, attribution fields) and the billing, state and machine fields of its detail, parsed at the boundary; every field but uid and createdAt optional.
- **Build** (src/model/build.ts): one per counted deployment: its list attribution (`name`, `projectId`, `target` (null is a preview), `source`, `creator`, `attribution.gitUser`, `gitSource`), `readyState`, `ready`, `machine` and a `Charge`.
- **Charge** (build.ts): `{ kind: "billed", cpuMs }` or `{ kind: "unavailable" }`; a `cpuTimeForBilling` that is missing or not a non-negative safe integer is unavailable, never repaired.
- **Coverage** (`coverageOf(builds)` in build.ts): `total` builds, `withBilling` (billed charge) and `unavailable`; the two add up to the total by construction.
- **TeamScope** (client.ts): `{ teamId }` or `{ slug }`, never both.
- **CpuMs** and **MicroUsd** (src/model/money.ts): branded non-negative safe integers, billed build CPU milliseconds and money in micro-dollars; `cpuMs()` rejects anything else, `sumCpuMs()` refuses an unsafe total. `PRICE_MICRO_USD_PER_CPU_MINUTE` (3,500, source and date in docs/ORACLE.md) is the one price; `microUsd()` is `floor((ms * 3,500 + 30,000) / 60,000)`, half up, and throws when the product is not a safe integer.
Planned (m2/m3), not in code:
- **Actor**: who triggered a build: human, bot, coding agent, or unknown (rules from git metadata only).
- **GhostBuild**: a billed build that produced nothing anyone used (definition in the m2 spec).
- **MachineSwitch**: a change of build machine type for a project over time (elastic moves included).

## Dependencies
Rule: latest stable only, each for a capability we use, Node built-ins first. `pnpm outdated` fails CI when anything
is behind; Dependabot opens weekly PRs. Installed rows are the lockfile versions with their npm release dates;
"planned" rows were npm latest on 2026-12-14 and are added by the task that first uses them.

| Package | Version (released) | Capability we use | Instead of |
|---|---|---|---|
| typescript | 7.0.2 (2026-07-08) | native compiler: `tsc --noEmit` fast enough for the per-edit hook | TS 5.x (slow typecheck) |
| tsdown | 0.23.10 (2026-12-10) | one-file ESM CLI bundle with shebang; runs publint itself (`publint` option; attw is off: bin-only package fails it with "Package has no types") | tsup + separate publint/attw; create-ts-fast (its author now points to create-tsdown) |
| publint | 0.3.25 (2026-10-01) | package.json vs build output check, run by tsdown | manual `npm pack` inspection |
| vitest | 5.1.2 (2026-11-25) | tests, inline snapshots of CLI output, `expectTypeOf` type tests (@vitest/coverage-v8 only once coverage is configured) | Jest |
| @biomejs/biome | 2.6.11 (2026-12-12) | lint + format in one binary, fast enough for the per-edit hook | ESLint + Prettier |
| knip | 6.55.0 (2026-12-09; 6.56.0 of 2026-12-13 waits for pnpm's release-age gate) | finds unused files, exports and dependencies (keeps agent leftovers out) | manual review |
| @oxc-parser/binding-wasm32-wasi | 0.161.0 (2026-11-30; equals knip's oxc-parser, not npm latest) | lets knip run on CPUs without AVX2 (AGENTS.md "Rules learned") | per-machine NODE_PATH hacks |
| @types/node | 26.6.12 (2026-12-10) | types for node: built-ins (newer than Node 22; the CI matrix catches 22-missing APIs) | none |
| zod | 4.6.7 (2026-10-12) | boundary schemas that keep unknown keys (`z.looseObject`) and infer types: no hand-written guards | valibot (smaller, but zod 4 `zod/mini` closes the gap) |
| oxc-parser | 0.161.0 (2026-11-30; equals knip's, not npm latest) | parses src/vercel/*.ts for `pnpm contract` (run on its WASI build, AGENTS.md "Rules learned"); TypeScript 7 has no JS compiler API | acorn (no TypeScript), a regex over code, zod runtime introspection (no file:line) |
| @napi-rs/keyring | 2.1.2 (2026-10-19; optionalDependency) | reads the token the Vercel CLI stored in the OS keyring (service `com.vercel.vercel-cli`), loaded lazily; any load or read failure means "unavailable" and discovery falls back to auth.json. The pinned Vercel CLI uses 1.2.0 (the same `Entry` API); its Linux default is Secret Service, then the kernel keyring | shelling out to `security`/`secret-tool`/PowerShell (three per-OS parsers) |
| @vercel/sdk | 1.28.75 (devDependency) | only test/sdk-proof.test.ts, which proves the SDK strips `duration.cpuTimeForBilling`; not used at runtime | our own fetch + zod for billing fields |
| fast-check | 4.11.0 (2026-11-21) | property tests: random field drift (test/drift.test.ts), later money and reconciliation invariants | hand-picked cases only |
| msw | 3.0.10 (2026-12-08; devDependency) | intercepts global fetch in tests (test/harness.ts); `onUnhandledFrame: 'error'` (msw 3's name for `onUnhandledRequest`) proves no real network | a local http server |
| satori or @takumi-rs/core | planned 0.65.0 (2026-12-13) / 2.23.2 (2026-12-12) | share card PNG (m3; pick by a render test) | @resvg/resvg-js (no release since 2024-03) |

Node built-ins used instead of packages: `util.parseArgs` (flags; no commander), `util.styleText` (colors, once the output has any; no
picocolors, last release 2024-10), global `fetch` + `AbortSignal.timeout` (no ofetch/undici), four workers sharing one iterator for the detail requests (no p-limit).
Not used: @vercel/sdk for billing fields (its response validation strips `duration.cpuTimeForBilling`; test/sdk-proof.test.ts proves it).
