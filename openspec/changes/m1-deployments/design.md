# Design

## Context
m0 left a GET-only client (429 retry only), auth discovery, the billing schema (`parseDeploymentBilling`), the field
registry and `pnpm contract`. The deployment list response (OpenAPI `GET /v7/deployments`) has no `duration` or
`resourceConfig`: billing fields exist only on `GET /v13/deployments/{idOrUrl}`, so m1 makes one detail request per
deployment.

## Goals / Non-Goals
**Goals:** complete, correctly scoped deployment collection; billing fields per deployment; honest coverage; retries
that match the Vercel CLI.
**Non-Goals:** money, totals, groupings (m2); `--json` and report layout (m3); caching between runs; progress bars.

## Decisions
- **List endpoint `/v7/deployments`, pagination from the CLI.** The pinned CLI calls `/v6/deployments`, which the pinned
  OpenAPI spec no longer documents; `pnpm contract` can cite only documented paths, so we call `/v7`. The loop is
  ported from the CLI's `Client.fetchPaginated` (`limit=100`, next page with `until=pagination.next`, 100 ms pause
  between pages, stop at a null `next`). We also send `since` (documented on `/v7`) so the server stops at the window
  start, and keep a client-side `createdAt` filter because `since` is not in the CLI's tests.
  Alternative: `/v6` as the CLI does: uncitable, rejected.
- **Fields read.** List: `deployments`, `deployments.uid`, `deployments.createdAt`, `pagination`, `pagination.next`.
  User: `user.defaultTeamId`. Vercel CLI config.json: `currentTeam` (cli-config types.ts). Detail: the m0 billing
  fields. Attribution fields (branch, author, creator) wait for m2, which first uses them.
- **Contract array items.** `resolves()` in tools/contract steps into `items` when a schema is an array, so
  `deployments.uid` is checked like an object path. No new path syntax.
- **Scope.** `--team` starting with `team_` → `teamId`, else `slug` (both documented query parameters on every
  endpoint used); this avoids the CLI's `/v2/teams/{idOrSlug}` lookup. Fallbacks follow `get-scope.ts`: saved
  `currentTeam`, then the northstar `defaultTeamId`, then the personal account. The client takes `teamId` or `slug`;
  `/v2/user` is still sent without either, as in the CLI.
- **Detail requests.** Four in flight via the 5-line promise pool docs/ARCHITECTURE.md already plans; 429/5xx handled
  by the client retry. A detail that still fails is "unavailable" (counted, never dropped), so one bad deployment
  cannot sink a 1,000-deployment run. A list-page failure fails the run (exit 1): a partial list would undercount.
- **Retry port.** Pin `cli/src/util/response-error.ts` (which statuses carry `retryAfterMs`) and the async-retry
  source at the version the CLI lockfile pins; port its defaults (factor 2, minTimeout 1 s; the CLI does not set `randomize`, so the backoff is exactly 1 s, 2 s, 4 s) into the
  existing loop with injected `sleep` and `random`. No async-retry dependency: the loop is a few lines.
- **Output.** One plain-text block on stdout: scope, window, `N deployments; M had billing data, K unavailable` (and `, U list entries unreadable` when list items could not be read).
  m3 replaces it with the report.

## Risks / Trade-offs
- [`/v7` differs from the CLI's `/v6` in a field we read] → we read only `uid`, `createdAt` and `pagination`, which
  the CLI's list command reads too; fixtures come from the `/v7` schema and the CLI list test mocks.
- [N detail calls are slow or rate-limited for big teams] → 4 in flight, CLI retry with skew; measured in a test with
  1,000 fixture deployments (fake timers) before m2 adds more.
- [Deployments still building have no billing data yet] → counted as unavailable, as the CLI prints "unavailable".
