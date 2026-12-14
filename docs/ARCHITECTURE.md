# Architecture

## Modules

`src/cli` coordinates the run. `index.ts` connects process I/O and selects color based on stdout and NO_COLOR.
`main.ts` parses flags, resolves the window and team, fetches builds, creates one report and returns the exit code.
For live scans, interactive stderr shows the selected scope and window before listing, then page and detail progress.
A custom `--api` requires a nonblank `VERCEL_TOKEN` and bypasses saved credentials. `--demo` bypasses
credential and team discovery and uses the sample window end for the retention check.

Report assembly, analysis and model modules are pure. Analysis and the Vercel adapters depend on the model, which imports neither.

- `src/report/report.ts` assembles the report from analysis and model values. `terminal.ts` renders it with
  optional color, a Fixes section, up to five rows per breakdown plus a combined “N more” row when needed,
  and up to ten machine switches. `fixes.ts` renders fix suggestion text and JSON snippets. `text.ts` formats counts, windows, CPU minutes
  and dollars. `json.ts` exports the full report in the format documented in [JSON.md](JSON.md).
  `card.ts` selects name-free card text and lazily loads Takumi and bundled Inter to render a 1200x630 PNG.
  `redact.ts` replaces names with stable placeholders and clears deployment IDs before rendering.
- `src/analysis/actor.ts` classifies actors. `breakdown.ts` groups and reconciles costs. `signals.ts` finds
  waste and machine switches. `fixes.ts` derives fix suggestions from builds and switches. `attributes.ts` normalizes empty attributes and formats project and branch labels.
  `group.ts` groups values by key.
- `src/model/build.ts` defines builds, state and target schemas, billing coverage and machine identity.
  `money.ts` prices CPU time. `window.ts` resolves Pacific dates and default bounds.

`src/vercel` handles network and credential I/O and parses deployments into builds.

- `auth.ts`: token discovery (VERCEL_TOKEN, then the Vercel CLI's auth.json or OS keyring) and the saved `currentTeam` from config.json.
- `client.ts`: read-only GET client with the Vercel CLI's retry rules (5xx and network errors retried, Retry-After honoured, other 4xx and timeouts not) and optional team scope (`teamId` or `slug` query parameter); `VercelApiError` carries the error kind, method, query-free path and optional status.
- `deployments.ts`: the paginated `/v7/deployments` list, filtered to the window; entries without a readable uid or createdAt count as unreadable; each kept entry carries only the registered attribution fields (wrong types become undefined except for the explicit unreadable target marker).
- `deployment.ts`: `/v13/deployments/{uid}` billing, state and machine fields; `fetchBuilds` (four detail requests in flight) returns one `Build` per listed deployment, in order.
- `user.ts`: `/v2/user` for the default team. `team.ts`: resolves a team ID to a display slug, keeping the ID on failure. `fields.ts`: the field registry. `lenient.ts`: zod fields that turn wrong types into "unavailable".

## Tooling and CI

- `tools/oracle` fetches pinned sources and checks upstream drift. `tools/contract` checks registry coverage and fixture sources against the [oracle](ORACLE.md).
- `tools/demo` runs `--demo`, which uses a local fetch function in `src/cli/demo.ts` and the shared fixture reader in `src/fixture-body.ts`. `pnpm demo` prints the README report and writes `docs/demo-card.png`. `test/readme.test.ts` uses the same `runDemo` function to compare stdout with the README block.
- [CI](../.github/workflows/ci.yml) tests and packages the CLI on the [supported matrix](../CONTRIBUTING.md#ci).
- On a `v*` tag, [release.yml](../.github/workflows/release.yml) runs `tools/release/check-tag.ts` before installation to require `v` followed by the exact package version. The read-only build job runs checks and packs the CLI. A separate job without a checkout publishes that tarball to npm with OIDC and provenance.

## Domain concepts (add a concept here before using it in two places)
### In code now
- **BillingWindow** (model/window.ts) gives the deployment list and report the same inclusive bounds in epoch milliseconds, `sinceMs` and `untilMs`.
- **Deployment** (vercel/deployments.ts and deployment.ts). `ListedDeployment` holds the uid, creation time and optional attribution. `DeploymentBilling` holds parsed detail fields.
- **Build** (model/build.ts) combines one counted deployment with its charge and optional state, ready time and machine. Unknown target and state strings survive parsing.
- **Charge** (model/build.ts) is billed with `cpuMs`, unavailable when a loaded detail lacks valid `cpuTimeForBilling`, or failed when the detail could not be loaded.
- **Coverage** (model/build.ts) counts all builds, split into `withBilling`, `unavailable` and `failed`.
- **CpuMs** (model/money.ts) represents billed CPU milliseconds as a branded non-negative safe integer. `sumCpuMs` rejects unsafe totals.
- **MicroUsd** (model/money.ts) represents whole micro-dollars. `microUsd` prices summed CPU at `PRICE_MICRO_USD_PER_CPU_MINUTE` (docs/ORACLE.md), rounds half up and rejects unsafe intermediate values.
- **Actor** (analysis/actor.ts) uses the first matching `ActorKind` from deployment metadata and sourced logins in order of coding agent, bot, human and unknown.
- **BuildTotal** (analysis/breakdown.ts) holds a build count, summed CPU and the price of that sum for the report, rows and fixes.
- **Row** (analysis/breakdown.ts) pairs a key or unavailable label with a BuildTotal. Each breakdown reconciles in CPU milliseconds.
- **WasteSignal** (analysis/signals.ts) counts billed builds and reports their IDs, CPU and cost separately for failures or cancellations and for superseded non-production builds.
- **MachineSwitch** (analysis/signals.ts) records the first deployment after a project changes purchase type or core count, both machines and whether Vercel selected the new one.
- **Fix** (analysis/fixes.ts) pairs a config suggestion with the billed build count, CPU and cost it addresses; kinds `pullRequestOnly` (upper bound for GitHub and GitLab previews by bots or agents or on eligible branches before ranking limits), `ignoreCommand` (bot and agent previews with usable commit logins, taking priority over branches), `deploymentEnabled` (top 5 remaining preview branches per project, excluding branches with production or unreadable targets during the window, for the 3 projects with the most CPU addressed) and `buildMachine` (one per project for elastic increases, pinning the machine before the first increase and combining all increased runs, or trying enhanced when all billed builds used fixed Turbo with no elastic switch). `report/fixes.ts` renders them.
- **Report** (report/report.ts) carries the version, scope, window, coverage including unreadable list entries, price and source, total, daily totals by Pacific creation date, all six breakdowns with every row, waste signals, machine switches and fixes.
- **TeamScope** (vercel/client.ts) identifies a team by id or slug.

## Dependencies
Rule: latest stable only, each for a capability we use, Node built-ins first. Dependabot opens weekly update PRs;
`pnpm outdated` is a manual check, not a CI gate (a new upstream release must not fail unrelated PRs). The table lists lockfile versions with npm release dates where available.

| Package | Version (released) | Capability we use | Instead of |
|---|---|---|---|
| typescript | 7.0.2 (2026-07-08) | native compiler: `tsc --noEmit` fast enough for the per-edit hook | TS 5.x (slow typecheck) |
| tsdown | 0.23.10 (2026-12-10) | one-file ESM CLI bundle with shebang; runs publint itself (`publint` option; attw is off: bin-only package fails it with "Package has no types") | tsup + separate publint/attw; create-ts-fast (its author now points to create-tsdown) |
| publint | 0.3.25 (2026-10-01) | package.json vs build output check, run by tsdown | manual `npm pack` inspection |
| vitest | 5.1.2 (2026-11-25) | tests, inline snapshots of CLI output, `expectTypeOf` type tests (@vitest/coverage-v8 only once coverage is configured) | Jest |
| @biomejs/biome | 2.6.11 (2026-12-12) | lint + format in one binary, fast enough for the per-edit hook | ESLint + Prettier |
| knip | 6.56.0 (2026-12-13) | finds unused files, exports and dependencies (keeps agent leftovers out) | manual review |
| @oxc-parser/binding-wasm32-wasi | 0.162.0 (2026-12-07; equals knip's oxc-parser, not npm latest) | lets knip run on CPUs without AVX2 (AGENTS.md "Rules learned") | per-machine NODE_PATH hacks |
| @types/node | 26.6.12 (2026-12-10) | types for node: built-ins (newer than Node 22; the CI matrix catches 22-missing APIs) | none |
| zod | 4.6.7 (2026-10-12) | boundary schemas that keep unknown keys (`z.looseObject`) and infer types: no hand-written guards | valibot (smaller, but zod 4 `zod/mini` closes the gap) |
| oxc-parser | 0.162.0 (2026-12-07; equals knip's, not npm latest) | parses src/vercel/*.ts for `pnpm contract` (run on its WASI build, AGENTS.md "Rules learned"); TypeScript 7 has no JS compiler API | acorn (no TypeScript), a regex over code, zod runtime introspection (no file:line) |
| @napi-rs/keyring | 2.1.2 (2026-10-19; optionalDependency) | reads the token the Vercel CLI stored in the OS keyring (service `com.vercel.vercel-cli`), loaded lazily; any load or read failure means "unavailable" and discovery falls back to auth.json. The pinned Vercel CLI uses 1.2.0 (the same `Entry` API); its Linux default is Secret Service, then the kernel keyring | shelling out to `security`/`secret-tool`/PowerShell (three per-OS parsers) |
| @vercel/sdk | 1.28.75 (devDependency) | only test/sdk-proof.test.ts, which proves the SDK strips `duration.cpuTimeForBilling`; not used at runtime | our own fetch + zod for billing fields |
| fast-check | 4.11.0 (2026-11-21) | property tests: random field drift (test/drift.test.ts), money and reconciliation invariants, fix snippet quoting | hand-picked cases only |
| msw | 3.0.10 (2026-12-08; devDependency) | intercepts global fetch in tests (test/harness.ts); `onUnhandledFrame: 'error'` (msw 3's name for `onUnhandledRequest`) proves no real network | a local http server |
| @takumi-rs/core | 2.23.2 (2026-12-12; optionalDependency, pinned) | share card PNG from an HTML string, loaded lazily (like @napi-rs/keyring); a load failure fails only `--card`. Measured 2026-12-14 on the i7-2600 (no AVX2, no SIGILL) and all 9 CI jobs: 9.6 MiB install, 52 KB PNG, 13 ms median render (34 ms cold); MIT OR Apache-2.0 | satori 0.65.0 + @resvg/resvg-js 2.6.2: same layout, but 35.2 MiB install, 73 ms median, MPL-2.0; resvg-js 2.6.2 is from 2024-03-26 (only an alpha since). Maintenance: takumi released 2026-12-12 |
| Inter SemiBold subset (font file, bundled) | wght 600, 33 KB, cut from Inter's variable TTF with fonttools (Basic Latin, Latin-1, common punctuation); SIL OFL 1.1, licence text next to it in src/report/fonts/OFL.txt (shipped in dist/fonts) | the card text; the one font file, no system fonts | takumi's built-in Geist (not our choice of look), a bigger full font |

The package ships Inter and its OFL licence in `dist/fonts` and the sample list and four detail fixtures in `dist/fixtures`.

Node built-ins used instead of packages: `util.parseArgs` (flags; no commander), `util.styleText` (colors on TTY stdout when `NO_COLOR` is unset; no
picocolors, last release 2024-10), global `fetch` + `AbortSignal.timeout` (no ofetch/undici), four workers sharing one iterator for the detail requests (no p-limit).
Not used: @vercel/sdk for billing fields (its response validation strips `duration.cpuTimeForBilling`; test/sdk-proof.test.ts proves it).
