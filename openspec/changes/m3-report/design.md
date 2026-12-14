# Design

## Context
src/cli/main.ts builds coverage, breakdowns, signals and switches inline and hands them to `renderReport` (plain
text, top 5 rows). Requirements: specs/ in this change. Every name shown comes from the API and is already passed
through `clean` (control characters) for the terminal. The scope line prints a saved or default team as its id.

## Goals / Non-Goals
**Goals:** one report value rendered three ways (terminal, JSON, card); fixes derived only from data already fetched;
redaction and the canary test covering every output.
**Non-Goals:** fetching project settings (`GET /v9/projects`) to see if a fix already applies; any write call; i18n.

## Decisions
- **One `Report` value** (src/report/report.ts) built once in main.ts from builds: scope, window, coverage, price,
  total, full breakdown rows, signals, switches, fixes. Terminal, JSON and card are pure functions of it; top-5
  collapsing moves into the terminal renderer so JSON keeps all rows. Alternative: each renderer recomputes: rejected
  (three places to reconcile).
- **Redaction is `Report → Report`**, applied before any renderer: placeholders by CPU order per kind, one `Map` per
  kind so a name keeps its placeholder; deployment ids removed. Fix text is generated after redaction, from the
  report's names, so snippets never hold a real name. Alternative: redact strings at print time: misses JSON keys and
  fix snippets.
- **Fixes** (src/analysis/fixes.ts, pure): rules in the spec order; each returns `{ kind, config, builds, cpuMs,
  microUsd }` where `config` is data (logins, branches, project + machine), and the snippet text is rendered by the
  report layer: `ignoreCommand` guards the grouped login checks with `[ "$VERCEL_ENV" != "production" ] &&` (exit 0 skips the
  build, per the ignored-build-step reference page), with each login shell-quoted and JSON-escaped; branches as a
  `git.deploymentEnabled` object (exact names: the pinned `GitDeploymentConfig` is `{ [branch]: boolean }` and no
  pinned source documents patterns). The machine fix prints the two OpenAPI `PATCH /v9/projects` fields and the
  dashboard is not named (no citable path).
- **Team slug**: port `get-team-by-id-or-slug` (`GET /v2/teams/{id}`, read `slug`) with its test; called only when
  the scope is a team id; any failure falls back to the id. Fields registered in src/vercel/fields.ts.
- **JSON**: `JSON.stringify(report, null, 2)` of a plain object built by `toJson(report)` with `schemaVersion: 1`;
  `undefined` mapped to `null` explicitly. Documented field by field in docs/JSON.md (one home); a test compares the
  doc's field list with the output keys.
- **Colors**: `util.styleText` with `{ stream: process.stdout }` validation semantics: color only when stdout is a TTY
  and `NO_COLOR`/`--json` are absent; decided once in index.ts and passed in CliDeps (tests set it).
- **Share card**: task 4.1 renders the same card markup with satori(+@resvg/resvg-js) and with @takumi-rs/core and
  picks by: works on the owner's i7-2600 (no AVX2) and all 9 CI jobs, install size, PNG byte size, render time. The
  chosen package is an optionalDependency loaded lazily (as @napi-rs/keyring is); a load failure makes only `--card`
  fail. One OFL font file ships in the package (licence file next to it). The card's text is produced from the report
  by one function so the "no names" test can check its strings.
- **Exit codes**: unchanged; a card failure after a printed report exits 1.

## Risks / Trade-offs
- [`ignoreCommand` replaces a project's existing ignored-build command] → the fix says "add, or combine with your
  existing ignoreCommand".
- [Elastic machine may be faster, the move may be wanted] → the fix states CPU addressed, not savings, and names the
  previous machine only.
- [Native PNG renderer fails on some platform] → optionalDependency, lazy load, report still printed.
- [Package size grows with a font] → pick a subset font; tasks 4.1 records the tarball size before and after.
- [Fix rules tuned on fixtures, not real teams] → beta label stays; invoice-match issue (m4) collects real cases.
