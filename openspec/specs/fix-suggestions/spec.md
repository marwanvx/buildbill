# fix-suggestions Specification

## Purpose

Turns the waste the analysis found into the exact config text that stops it, with the CPU and cost of the builds each
fix addresses, without ever changing the user's project.

## Requirements

### Requirement: Bot and agent preview builds
For billed non-production builds whose commit author has type `Bot`, a `[bot]` login suffix or a known agent login,
exclude logins seen on any human build in the window. Compare logins case-insensitively for eligibility.
For the remaining usable logins the CLI SHALL suggest one vercel.json
`ignoreCommand` that exits 0 (skips the build) only when `VERCEL_ENV` is not `production` and
`VERCEL_GIT_COMMIT_AUTHOR_LOGIN` equals one of those logins, and SHALL state the count, CPU minutes and cost of those builds.

#### Scenario: Dependabot previews
- **WHEN** two billed preview builds by `dependabot[bot]` used 120,000 CPU ms in total
- **THEN** a fix names `dependabot[bot]` in an `ignoreCommand` line and says it addresses 2 builds and 2.0 CPU minutes

#### Scenario: Production bot build
- **WHEN** the only bot build has target `production`
- **THEN** no bot fix is suggested

### Requirement: Costly preview branches
The CLI SHALL name each project and suggest a vercel.json `git.deploymentEnabled` map setting up to 5 branches
to `false` per project, ranked by billed non-production CPU remaining after the bot fix. Exclude "unavailable"
and branches with a production build or an unreadable target in that project during the window, even without billing. Show only the
3 projects with the most CPU addressed and give each suggestion's billed build count, CPU minutes and cost.

#### Scenario: Two feature branches
- **WHEN** human preview builds on `feat-a` (3 CPU minutes) and `feat-b` (1 CPU minute) are billed for project `web`
- **THEN** the fix names project `web`, reads `"git": { "deploymentEnabled": { "feat-a": false, "feat-b": false } }` and addresses 4.0 CPU minutes

#### Scenario: A production branch is a preview branch in another project
- **WHEN** projects `web` and `docs` both have billed human previews on `main` and only `web` has a production build on `main` in the window, with unavailable billing
- **THEN** only the `Project "docs" vercel.json` suggestion lists `main` and counts only the `docs` previews

### Requirement: Elastic machine move
For each project with elastic switches to more cores, the CLI SHALL suggest one fixed build machine
(`resourceConfig.buildMachineSelection` `fixed`, `buildMachineType` the previous machine type before the first elastic increase
when supported by the OpenAPI enum). Sum billed CPU on each increased machine until the next
switch and price the combined total once per project.

#### Scenario: Elastic move to enhanced
- **WHEN** a project moved elastically from `standard` 4 cores to `enhanced` 12 cores and then billed 24 CPU minutes
- **THEN** a fix names the project, `fixed` and `standard`, and addresses 24.0 CPU minutes

#### Scenario: Move chosen by the team
- **WHEN** the switch has `machineSelectionType` `fixed`
- **THEN** no machine fix is suggested

### Requirement: Addresses, never saves
Each fix SHALL be worded as the builds it addresses, never as guaranteed savings, and the CLI SHALL say that fixes may
overlap and are never applied by buildbill.

#### Scenario: Wording
- **WHEN** any fix is printed
- **THEN** its line contains "addresses" and the Fixes section ends with the note that buildbill changes nothing
