# JSON report, schema version 1

Run `npx buildbill --json` to write one report to stdout. Errors go to stderr. A `--card` failure can occur after JSON has printed.
For live scans, an interactive terminal also shows the scope, window and scan progress. `--redact` hides the team there too.
With `--demo --json`, the report uses fixed offline data and includes a `demo` label. The retention warning only appears in live terminal reports.
The report includes names and deployment IDs. Review it before sharing.

With `--redact`, a team `scope` becomes `"team"` (a personal account stays null). Project names and IDs, branches and author logins become
`project-N`, `branch-N` and `login-N` throughout the report, including fix snippets. Each kind starts at 1
in descending CPU order. Names found only in switches or fixes follow in order of appearance.
Both signal `uids` arrays become empty and each machine switch `uid` becomes an empty string.
Counts and costs stay unchanged. Replace placeholders before using a snippet.

Branch keys use `<project>/<branch>`. Project and branch rows use the name unless multiple IDs share it in the window. A missing or shared name falls back to the ID, then `unavailable`.
A missing branch gives a null key. Branches keep embedded slashes, as in `web/feature/search`.
Redaction assigns a branch number per project and branch pair. For example, `web/main` and `docs/main`
might become `project-1/branch-1` and `project-2/branch-2`. Historical names for one project ID share a project number. Rows and fixes reuse the same branch number for a ref across renames.

`coverage.withBilling + coverage.unavailable + coverage.failed` equals `coverage.total`.
Only `withBilling` contributes to costs. If it is zero, a zero total means there was no measured CPU data.

Paths use `[]` for each array element. Only `scope` and row `key` can be null.
Each fix includes only the config fields for its kind. CPU is measured in whole milliseconds.
Costs are estimates before credits or included usage, in millionths of a US dollar.
Each amount is rounded half up after summing CPU, so rounded rows can differ from the total by a few micro-dollars.

| Path | Type | Meaning |
|---|---|---|
| `demo` | string | Only present with `--demo`. Identifies the sample data and its sources. |
| `schemaVersion` | integer | Format version, currently 1 |
| `version` | string | buildbill package version |
| `disclaimer` | string | Estimate from billed CPU time; not yet checked against a Vercel invoice. |
| `scope` | string or null | Team slug or ID, null for a personal account |
| `window` | object | Inclusive Pacific Time window, defaulting to the previous 29 dates and today through now |
| `window.since` | string | First day, YYYY-MM-DD |
| `window.until` | string | Last day, YYYY-MM-DD |
| `window.timeZone` | string | Pacific Time (America/Los_Angeles) |
| `window.sinceMs` | integer | Inclusive start in Unix milliseconds |
| `window.untilMs` | integer | Inclusive end in Unix milliseconds |
| `days` | array | One entry per Pacific calendar day in order, including empty days |
| `days[].date` | string | Deployment creation date, YYYY-MM-DD |
| `days[].builds` | integer | All readable deployments that day |
| `days[].withBilling` | integer | Deployments with billing data that day |
| `days[].cpuMs` | integer | Billed CPU milliseconds, summing across days to `total.cpuMs` |
| `days[].microUsd` | integer | Estimate rounded per day, so the sum can differ from the window estimate |
| `coverage` | object | Availability of billing data |
| `coverage.total` | integer | Readable deployments in the window |
| `coverage.withBilling` | integer | Deployments with usable billed CPU |
| `coverage.unavailable` | integer | Loaded details without usable billed CPU |
| `coverage.failed` | integer | Details that failed to load or parse, including requests skipped after rate limiting |
| `coverage.unreadable` | integer | List entries missing a usable ID or creation time, excluded from coverage.total |
| `price` | object | Rate used for every estimate |
| `price.microUsdPerCpuMinute` | integer | Micro-dollars per CPU minute |
| `price.source` | string | Pricing reference URL |
| `total` | object | Sum over builds with billing data, zero when there are none |
| `total.builds` | integer | Billed build count |
| `total.cpuMs` | integer | Total billed CPU |
| `total.microUsd` | integer | Estimated total cost |
| `breakdowns` | array of objects | Six independent groupings of billed builds |
| `breakdowns[].name` | string | branch, author, actor, project, target or machine |
| `breakdowns[].rows` | array of objects | All groups in descending CPU order |
| `breakdowns[].rows[].kind` | string | `key` for a known group or `unavailable` for missing data |
| `breakdowns[].rows[].key` | string or null | Group label, null only for an unavailable group |
| `breakdowns[].rows[].builds` | integer | Billed builds in the group |
| `breakdowns[].rows[].cpuMs` | integer | Group CPU |
| `breakdowns[].rows[].microUsd` | integer | Estimated group cost |
| `failedOrCanceled` | object | Billed builds in ERROR or CANCELED state |
| `failedOrCanceled.count` | integer | Matching build count |
| `failedOrCanceled.cpuMs` | integer | Matching CPU |
| `failedOrCanceled.microUsd` | integer | Estimated matching cost |
| `failedOrCanceled.uids` | array of strings | Matching deployment IDs |
| `superseded` | object | Billed non-production builds with a newer deployment on the same project and branch before readiness. Replacements after `--until` are excluded. |
| `superseded.count` | integer | Superseded build count |
| `superseded.cpuMs` | integer | Superseded CPU |
| `superseded.microUsd` | integer | Estimated superseded cost |
| `superseded.uids` | array of strings | Superseded deployment IDs |
| `machineSwitches` | array of objects | All observed changes in machine type or core count per project |
| `machineSwitches[].project` | string | Project name or ID |
| `machineSwitches[].projectKey` | string | Project ID or, when absent, name used for grouping |
| `machineSwitches[].at` | number | Creation time of the first deployment on the new machine, in Unix milliseconds |
| `machineSwitches[].uid` | string | ID of that deployment |
| `machineSwitches[].from` | object | Previous machine |
| `machineSwitches[].from.purchaseType` | string | Previous purchase type |
| `machineSwitches[].from.cores` | number | Previous vCPU count |
| `machineSwitches[].to` | object | New machine |
| `machineSwitches[].to.purchaseType` | string | New purchase type |
| `machineSwitches[].to.cores` | number | New vCPU count |
| `machineSwitches[].elastic` | boolean | True when Vercel reports elastic selection for the new machine |
| `fixes` | array of objects | Suggestions can overlap. When present, `pullRequestOnly` comes first. Its totals are upper bounds because PR state is unknown. |
| `fixes[].kind` | string | `pullRequestOnly`, `ignoreCommand`, `deploymentEnabled` or `buildMachine` |
| `fixes[].config` | object | Inputs for this suggestion |
| `fixes[].config.preset` | string | Ignored Build Step dashboard label for `pullRequestOnly` (counts only `github` and `gitlab` previews) |
| `fixes[].config.logins` | array of strings | Bot or agent commit logins for `ignoreCommand` |
| `fixes[].config.branches` | array of strings | Up to five preview branches per project for `deploymentEnabled`, excluding branches with production builds or unreadable targets in the window. Only the three projects with the most CPU addressed appear. Omitted when any list entry is unreadable. |
| `fixes[].config.project` | string | Project name or ID for `deploymentEnabled` and `buildMachine` |
| `fixes[].config.machine` | string | Suggested fixed type, either the previous machine before an elastic increase or `enhanced` for fixed Turbo |
| `fixes[].config.from` | string | `turbo` only for fixed Turbo suggestions. Totals describe historical use. Builds may take longer on enhanced. |
| `fixes[].builds` | integer | Billed builds addressed |
| `fixes[].cpuMs` | integer | CPU addressed |
| `fixes[].microUsd` | integer | Estimated cost addressed |
| `fixes[].snippet` | string | Rendered JSON configuration text for vercel.json or project settings, or the JSON-quoted dashboard label for `pullRequestOnly` |
