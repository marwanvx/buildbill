# m1-deployments

## Why
m0 proves buildbill can sign in safely; it still shows nothing about a bill. Before any cost math (m2) the tool must
reliably collect every deployment of a team in a billing window, with the billing fields Vercel reports for each, and
say how many of them actually had billing data.

## What Changes
- `buildbill [--team <slug|team_id>] [--since YYYY-MM-DD] [--until YYYY-MM-DD]` lists the scope's deployments created
  in the window (UTC days, default the last 30 days) across every page, then reads each deployment's billing fields.
- Team scope like the Vercel CLI: `--team`, else the team the Vercel CLI saved (`currentTeam` in its config.json),
  else the user's default team, else the personal account.
- Terminal output replaces the m0 "signed in" line: the scope, the window, the deployment count and the coverage
  ("1,204 of 1,230 deployments had billing data; 26 unavailable").
- The HTTP client retries server errors and network failures the way the Vercel CLI does, in addition to 429.
- The contract check learns array items, so list fields (`deployments.uid`) are cited like any other.

## Capabilities

### New Capabilities
- `deployment-listing`: the window, team scope, paginated deployment list, per-deployment billing fields and the
  coverage line.

### Modified Capabilities
- `safe-access`: adds the Vercel CLI's retry on 5xx and network errors.

## Impact
- Code: src/vercel (list, scope, retry), src/cli (flags, output), tools/contract (array items), test fixtures.
- Oracle sources (docs/ORACLE.md): Vercel CLI `list`, `get-pagination-opts`, `client.ts` (`fetchPaginated`, retry),
  `get-scope.ts`, `cli-config/src/types.ts` (`currentTeam`), `inspect` (billing fields); OpenAPI `GET /v7/deployments`,
  `GET /v13/deployments/{idOrUrl}`, `GET /v2/user` (`defaultTeamId`). New pin: `cli/src/util/response-error.ts` and the
  async-retry version the CLI's lockfile pins.
- No new runtime dependency.

## Out of scope
Prices, CPU-minute totals and any grouping (m2); `--json`, tables and fix suggestions (m3); project filters; reading
`.vercel/project.json` links (buildbill reports a whole team, not the linked project).
