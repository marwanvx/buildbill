# Oracle: where buildbill's truth comes from

The owner has no Vercel Pro account, so nothing is "verified" by a live run. Every fact about Vercel's API and
billing comes from one of these pinned sources. `tools/oracle/manifest.json` holds each URL, commit and sha256;
`pnpm oracle:fetch` downloads and verifies them into `tools/oracle/cache/`.

| Source | Pin | What it defines |
|---|---|---|
| Vercel CLI `packages/cli/src/commands/inspect/index.ts` and `packages/cli/src/util/deploy/get-build-machine-resource-config.ts` (maps `buildMachine` to cores, memory, machine, selection) | vercel/vercel@155eacfa16840e68ae54bc50ee72fc8e16733857 | billing fields: `duration.timeToReady`, `duration.timeToContainerExit`, `duration.timeForBilling`, `duration.cpuTimeForBilling`, `resourceConfig.buildMachine.{purchaseType,machineSelectionType,cores}`; "unavailable" when missing |
| Vercel CLI `packages/cli/test/unit/commands/inspect/index.test.ts` and its mock `packages/cli/test/mocks/deployment.ts` (`useDeployment` sets no `duration` or `resourceConfig`, so fixture bodies hold only what each test assigns) | same commit | golden numbers and fixture shapes (e.g. timeForBilling 60,000 ms x 12 cores = cpuTimeForBilling 720,000 ms = 12 CPU minutes) |
| Vercel CLI auth, team scope, `list`, client sources | same commit; paths in the manifest: `packages/cli-config/src/{paths,cred-storage,types}.ts` (config dir per OS via xdg-app-paths `com.vercel.cli`, legacy `~/.now`; `auth.json`; file vs keyring storage), `packages/cli/src/util/config/{global-path,files}.ts` (`--global-config`, not supported), `packages/cli-config/src/cli-config.ts` (BOM-stripped JSON read of auth.json/config.json), `packages/cli/src/index.ts` (`--token` flag, then `VERCEL_TOKEN`, then the stored token), plus the npm sources the CLI's lockfile pins for the config dir: `xdg-app-paths@5.1.0` and `xdg-portable@7.3.0` (`npm:` entries, fetched from jsDelivr), `packages/cli-auth/credentials-store.ts`, `packages/cli/src/util/get-scope.ts`, `packages/cli/src/util/client.ts` (`VERCEL_TOKEN`/`--token`, `teamId` query, retry rules in `Client.fetch`, `fetchPaginated`), `packages/cli/src/util/response-error.ts` and `errors-ts.ts` (`APIError.retryAfterMs`: only 429 and 503, a 429 without a readable header is 0; `parseRetryAfterHeaderAsMillis`: seconds or HTTP date; no unit test exists for response-error at the pin), plus the npm sources the CLI's lockfile pins for the retry loop: `async-retry@1.1.3` (the `packages/cli` importer) and `retry@0.10.1` (its dependency; defaults factor 2, minTimeout 1 s, maxTimeout Infinity, randomize false), `packages/cli/src/commands/whoami/index.ts` + `packages/cli/src/util/get-user.ts` (`GET /v2/user` without `teamId`, the whoami call), `packages/cli/src/commands/list/index.ts` + `get-pagination-opts.ts` (`/v6/deployments`, which the pinned OpenAPI no longer documents, so the code calls `/v7`; `until`/`pagination.next`), plus their tests | token file location per OS, team selection, deployment pagination, retry and backoff |
| Vercel OpenAPI spec `vercel-spec.json` | vercel/sdk@e24ac49da8debe3cbd2b9f972b9ce53a77ebed4b (committed 2026-12-11), sha256 in manifest | every other field: deployments list/detail, `meta` git fields, `resourceConfig.buildMachine.purchaseType` enum, project elastic build-machine fields. It is `https://openapi.vercel.sh/` plus the SDK title overlay (`.speakeasy/workflow.yaml`), pinned by commit because the live URL moves. At this pin the spec has `duration.timeForBilling` and `machineSelectionType` but not `duration.cpuTimeForBilling` |
| Changelog "Deployments now show billable duration and CPU minutes" (2026-09-21) | `kind: reference`, URL and quote in the manifest, checked 2026-12-14 | billable duration = build + post-build, rounded up to a whole minute; CPU minutes = billable minutes x vCPUs |
| Vercel pricing docs `https://vercel.com/docs/pricing` | `kind: reference`, checked 2026-12-14 | the one price constant: "For paid teams, build usage starts at $0.0035 per CPU minute." (= 3,500 micro-dollars) |

Rules:
- `pnpm oracle:fetch` verifies cached files without downloading and fails, naming the file, when one differs from its
  manifest sha256; `node tools/oracle/fetch.ts --pin` fills empty sha256 values for a new pin. `reference` entries
  (HTML pages) are not fetched or hashed.
- A change to a pin is its own commit: re-fetch, diff the field registry, update fixtures, note it in CHANGELOG.
- `.github/workflows/oracle-drift.yml` (Mondays, or a manual dispatch) runs `pnpm oracle:drift`: it re-fetches every pinned file at its
  upstream head (GitHub raw `HEAD`, jsDelivr latest), re-runs the contract's registry check against those heads, and
  lists files whose sha256 moved. A registry field missing at head (or a source file gone) opens one issue, or comments
  on the open one; changed files with every field intact appear only in the job summary.
- Never "fix" a test by editing an oracle fixture.
