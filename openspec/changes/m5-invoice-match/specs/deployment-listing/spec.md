# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: Interactive listing progress
Only when stderr is a TTY, the CLI SHALL write `buildbill: <scope> (<reason>), <window>` to stderr before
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
