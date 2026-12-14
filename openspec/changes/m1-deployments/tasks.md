# Tasks

## 1. Client, contract and oracle
- [x] 1.1 Pin `packages/cli/src/util/response-error.ts` and the async-retry source (version from the CLI's pnpm-lock.yaml) in tools/oracle/manifest.json and docs/ORACLE.md; port the retry (5xx and network after async-retry backoff, Retry-After plus skew, other 4xx and timeouts bail, 3 retries) into src/vercel/client.ts with the CLI client tests ported; verify `pnpm vitest run test/client.test.ts` covers the three safe-access retry scenarios.
- [x] 1.2 Contract: step into array `items`; register `deployments`, `deployments.uid`, `deployments.createdAt`, `pagination`, `pagination.next` (get `/v7/deployments`), `user.defaultTeamId` and config.json `currentTeam`; verify `pnpm contract` passes and fails on a planted `deployments.nope` (test/contract.test.ts).
- [ ] 1.3 Refactor check (duplicated helpers, stringly-typed values, missing domain types, knip clean); verify `pnpm ci:all`.

## 2. Deployment listing
- [x] 2.1 Fixtures: list pages under test/fixtures/list (from the `/v7/deployments` OpenAPI schema and the CLI list test mocks; each names its source), details reuse test/fixtures/inspect; verify test/inspect-fixtures.test.ts-style source check passes for the new files.
- [x] 2.2 `--since`/`--until` and the paginated list (ported `fetchPaginated`, `since` sent, client-side window filter); verify the Billing window and Every page scenarios in test/deployments.test.ts.
- [ ] 2.3 Team scope (`--team`, saved `currentTeam`, `defaultTeamId`, personal) through the client's `teamId`/`slug`; verify the Team scope scenarios in test/cli.test.ts.
- [ ] 2.4 Detail fetch per deployment (4 in flight), coverage line replacing the m0 "signed in" output; extend the canary test to every new path and the drift property test to list pages; verify the Billing fields and Coverage scenarios plus test/canary.test.ts and test/drift.test.ts.
- [ ] 2.5 Rewrite docs/ARCHITECTURE.md module and domain sections to match the code, update CONTRIBUTING/AGENTS command rows and the --help text; refactor check; verify `pnpm ci:all`.

## Workflow follow-up
- Archive m1-deployments once every verification passes on CI and the docs match the code.
