# deployment-listing Specification

## Purpose

Collects every deployment of one Vercel scope in a billing window, with the billing fields Vercel reports for each,
and states how many had billing data.

## Requirements

### Requirement: Billing window
The CLI SHALL accept `--since` and `--until` as dates on or after 2000-01-01 in Pacific Time (America/Los_Angeles, YYYY-MM-DD, both days inclusive)
and print the window it used. It SHALL use local midnight through the millisecond before the next local midnight,
defaulting the end to now and the start to midnight 29 calendar dates before the end date.

#### Scenario: Default window
- **WHEN** the user runs `buildbill` with no window flags against the mock API
- **THEN** the deployment list request asks for deployments created from Pacific midnight 29 dates before today through now, and the output names that window

#### Scenario: Invalid window
- **WHEN** either date is malformed or before 2000-01-01, or `--since` is later than `--until`
- **THEN** the CLI exits 2 with a usage message and makes no request

#### Scenario: Daylight saving changes
- **WHEN** both flags specify 2026-03-08 or both specify 2026-11-01
- **THEN** the window covers 23 or 25 hours respectively

### Requirement: Every page of the window
The CLI SHALL read every page of the deployment list (OpenAPI `GET /v7/deployments`, pagination ported from the Vercel
CLI `fetchPaginated`: `until` = the previous page's `pagination.next`) until `pagination.next` is null, and SHALL
count only deployments whose `createdAt` lies in the window.

#### Scenario: Three pages
- **WHEN** the mock API serves three pages whose last `pagination.next` is null
- **THEN** the CLI requests exactly three pages, each after the first with `until` set to the previous `pagination.next`, and counts the deployments of all three

#### Scenario: Deployment outside the window
- **WHEN** a page holds a deployment created before `--since`
- **THEN** it is not counted

### Requirement: Team scope
The CLI SHALL scope requests as the Vercel CLI does: `--team` (a `team_` id as `teamId`, anything else as `slug`),
else `currentTeam` from the Vercel CLI config.json, else `user.defaultTeamId` from `GET /v2/user`, else no team.

#### Scenario: Team flag with a slug
- **WHEN** the user runs `buildbill --team acme`
- **THEN** every deployment request carries `slug=acme` and no `teamId`

#### Scenario: Saved team
- **WHEN** no `--team` is given and the Vercel CLI config.json holds `currentTeam`
- **THEN** every deployment request carries that `teamId`

#### Scenario: Team not accessible
- **WHEN** the mock API answers the list request with 403
- **THEN** the CLI exits 1 and the error message gives the HTTP status, naming a saved team but never echoing the `--team` value (it could be a mistyped token)

### Requirement: Billing fields per deployment
Unless persistent rate limiting stops further requests, the CLI SHALL read each counted deployment once
with `GET /v13/deployments/{uid}` and take its billing fields as
the pinned Vercel CLI inspect command does; a loaded detail without `duration.cpuTimeForBilling` is "unavailable",
never estimated from other fields.

#### Scenario: Billing data present
- **WHEN** a deployment's detail is the inspect fixture with `cpuTimeForBilling` 720,000
- **THEN** it counts as having billing data

#### Scenario: Billing data missing
- **WHEN** a deployment's detail lacks `duration.cpuTimeForBilling` (inspect fixture with seconds only)
- **THEN** it counts as unavailable and the run still exits 0

#### Scenario: Failed detail
- **WHEN** a detail request returns 403 or 404, exhausts retries or yields an unreadable response
- **THEN** the deployment counts as failed and the run still exits 0

#### Scenario: Persistent rate limiting
- **WHEN** three consecutive detail requests finish with HTTP 429 after retries
- **THEN** the CLI stops starting detail requests, counts skipped deployments as failed, warns once on stderr about partial coverage and exits 0

### Requirement: Coverage line
The CLI SHALL print the scope, the window, the deployment count and separate counts for deployments with billing data,
without billing data and with failed detail loads. These counts SHALL sum to the deployment count.

#### Scenario: Mixed coverage
- **WHEN** the window holds 3 deployments and one lacks billing data
- **THEN** the output says 2 of 3 deployments had billing data and 1 was without billing data, and exits 0

#### Scenario: Empty window
- **WHEN** the list holds no deployment in the window
- **THEN** the output says no deployments were found in the window for the scope, and exits 0

### Requirement: Team shown by slug
For a team ID, the CLI SHALL skip the display lookup with `--redact` or when rate limits stop detail fetching.
It SHALL show `team` for a redacted report and keep the ID for an unredacted rate-limited report.
Otherwise, for a team ID, the CLI SHALL print the team's `slug` from `GET /v2/teams/{teamId}` (as the Vercel
CLI get-team-by-id-or-slug reads it) in the scope line; when that request fails or has no slug it SHALL print the id
and continue.

#### Scenario: Saved team
- **WHEN** config.json holds `currentTeam` `team_123` and the team endpoint answers slug `acme`
- **THEN** the scope line names team acme

#### Scenario: Team lookup fails
- **WHEN** the team endpoint answers 500 after retries
- **THEN** the scope line names team team_123 and the run exits 0

### Requirement: Interactive listing progress
The CLI SHALL suppress scope and progress messages in `--demo` mode.
For live scans with a TTY on stderr, the CLI SHALL write `buildbill: <scope> (<reason>), <window>` to stderr before
the first list request. The reason SHALL be `--team`, `saved team`, `default team` or `personal account`.
The CLI SHALL update `listed N deployments` in place with a carriage return after each page, counting unique
in-window deployments, and end that line with a newline before detail progress or errors.
With `--redact` the scope SHALL hide team names and IDs.

#### Scenario: Interactive scan
- **WHEN** stderr is interactive and the user selects a team with `--team`
- **THEN** stderr names the team, flag and window before listing and shows the cumulative count after each page

#### Scenario: Redacted JSON
- **WHEN** stderr is interactive and the user runs `--json --redact` for a team
- **THEN** stderr shows the scope as `team` and stdout contains only the JSON report

#### Scenario: Redirected stderr
- **WHEN** stderr is piped to a file
- **THEN** no scope or progress messages are added to stderr
