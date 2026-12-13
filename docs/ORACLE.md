# Oracle: where buildbill's truth comes from

The owner has no Vercel Pro account, so nothing is "verified" by a live run. Every fact about Vercel's API and
billing comes from one of these pinned sources. `tools/oracle/manifest.json` holds each URL, commit and sha256;
`pnpm oracle:fetch` downloads and verifies them into `tools/oracle/cache/`.

| Source | Pin | What it defines |
|---|---|---|
| Vercel CLI `packages/cli/src/commands/inspect/index.ts` | vercel/vercel@155eacfa16840e68ae54bc50ee72fc8e16733857 | billing fields: `duration.timeToReady`, `duration.timeToContainerExit`, `duration.timeForBilling`, `duration.cpuTimeForBilling`, `resourceConfig.buildMachine.{purchaseType,machineSelectionType,cores}`; "unavailable" when missing |
| Vercel CLI `packages/cli/test/unit/commands/inspect/index.test.ts` | same commit | golden numbers and fixture shapes (e.g. timeForBilling 60,000 ms x 12 cores = cpuTimeForBilling 720,000 ms = 12 CPU minutes) |
| Vercel CLI auth, team scope, `list` command sources | same commit (paths recorded by m0 task 2.1) | token file location per OS, team selection, deployment pagination |
| Vercel OpenAPI spec `https://openapi.vercel.sh/` | snapshot sha256 in manifest (13 MB, 2026-12-13) | every other field: deployments list/detail, `meta` git fields, `resourceConfig.buildMachine.purchaseType` enum, project elastic build-machine fields |
| Changelog "Deployments now show billable duration and CPU minutes" (2026-09-21) | URL | billable duration = build + post-build, rounded up to a whole minute; CPU minutes = billable minutes x vCPUs |
| Vercel pricing docs (build CPU price per minute) | URL + date, recorded by m0 | the one price constant |

Rules:
- A change to a pin is its own commit: re-fetch, diff the field registry, update fixtures, note it in CHANGELOG.
- A weekly CI job re-fetches the unpinned heads and opens an issue when a registry field changes or disappears.
- Never "fix" a test by editing an oracle fixture.
