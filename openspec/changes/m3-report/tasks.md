# Tasks

## 1. Report value, team slug and terminal layout
- [x] 1.1 `Report` value built once in main.ts (scope, window, coverage, price, total, all breakdown rows, signals, switches); terminal renderer moves top-5 collapsing into itself; existing inline snapshots stay byte-identical; verify `pnpm vitest run test/cli.test.ts test/canary.test.ts`.
- [x] 1.2 Pin `packages/cli/src/util/teams/get-team-by-id-or-slug.ts` and its test in tools/oracle/manifest.json and docs/ORACLE.md; register `slug` (OpenAPI `GET /v2/teams/{teamId}`); port the lookup and its test; scope line shows the slug, falls back to the id; verify the "Team shown by slug" scenarios, `pnpm contract`, `pnpm oracle:fetch`.
- [x] 1.3 Terminal layout: section order with a Fixes placeholder ("none"), colors via `util.styleText` only on a TTY without `NO_COLOR`; verify the terminal-report scenarios in test/cli.test.ts (no ESC when piped or NO_COLOR).
- [x] 1.4 Refactor check (duplicated helpers, stringly-typed values, missing domain types, knip clean); docs/ARCHITECTURE.md modules; verify `pnpm ci:all`.

## 2. Fix suggestions
- [x] 2.1 Pin `packages/config/src/types.ts` (`GitConfig.deploymentEnabled`, `GitDeploymentConfig`, `ignoreCommand`) at the same commit; add reference rows with quotes for `VERCEL_GIT_COMMIT_AUTHOR_LOGIN` (system environment variables page) and the ignored build step exit codes; cite `PATCH /v9/projects/{idOrName}` `resourceConfig.buildMachineSelection`/`buildMachineType`; verify `pnpm oracle:fetch` and docs/ORACLE.md rows.
<<<<<<< HEAD
- [x] 2.2 Fix rules (bot/agent `ignoreCommand`, top-5 `git.deploymentEnabled` excluding bot-fixed builds and unavailable branches, elastic machine move to more cores) with CPU, cost and build count addressed; logins and branches safely quoted (fast-check: any string yields valid JSON and a shell word that round-trips); verify every fix-suggestions scenario in test/fixes.test.ts.
=======
- [ ] 2.2 Fix rules (bot/agent `ignoreCommand`, top-5 `git.deploymentEnabled` excluding bot-fixed builds and unavailable branches, elastic machine move to more cores) with CPU, cost and build count addressed; logins and branches safely quoted (fast-check: any string yields valid JSON and a shell word that round-trips); verify every fix-suggestions scenario in test/fixes.test.ts.
>>>>>>> origin/main
- [ ] 2.3 Fixes section in the terminal ("addresses", overlap note, "buildbill changes nothing"); verify inline snapshots in test/cli.test.ts and test/canary.test.ts.
- [ ] 2.4 Refactor check; docs/ARCHITECTURE.md domain concept **Fix**; verify `pnpm ci:all`.

## 3. JSON and redaction
- [ ] 3.1 `--json`: `schemaVersion` 1, integers only, all rows, `null` for unavailable, errors only on stderr; docs/JSON.md lists every field and a test checks the doc against the output keys; `--help` row; verify the json-report scenarios in test/json.test.ts.
- [ ] 3.2 `--redact` as Report → Report before every renderer, placeholders by CPU order, deployment ids dropped, fix text from redacted names; fast-check: no input name survives in terminal or JSON output and CPU figures are unchanged; verify the redaction scenarios in test/redact.test.ts.
- [ ] 3.3 Extend test/canary.test.ts to `--json` and `--redact`; refactor check; README/CONTRIBUTING rows for the new flags; verify `pnpm ci:all`.

## 4. Share card
- [ ] 4.1 Render test: the same card with satori + @resvg/resvg-js and with @takumi-rs/core (latest versions from npm, docs via context7) on the owner's machine and one CI run of the 9 jobs; record install size, tarball size, PNG size and render time; pick one, update the docs/ARCHITECTURE.md "Dependencies" row (version, date, why, alternative) and drop the other; verify the decision table in the PR description and `pnpm ci:all`.
- [ ] 4.2 `--card <file>`: 1200x630 PNG, bundled OFL font with its licence, lazy optional load, card text from one function; verify the share-card scenarios in test/card.test.ts (PNG signature and IHDR size, no names in card text, unwritable path exits 1 after printing the report).
- [ ] 4.3 Refactor check; README section for `--card`; `npm pack` size noted in docs/ARCHITECTURE.md; verify `pnpm ci:all`.

## Workflow follow-up
- Archive m3-report once every verification passes on CI and the docs match the code.
