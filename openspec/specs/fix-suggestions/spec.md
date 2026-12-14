# fix-suggestions Specification

## Purpose

Turns the waste the analysis found into the exact config text that stops it, with the CPU and cost of the builds each
fix addresses, without ever changing the user's project.

## Requirements

### Requirement: Bot and agent preview builds
For billed non-production builds whose commit author has type `Bot`, a `[bot]` login suffix or a known agent login,
exclude logins seen on any human build in the window. Compare logins case-insensitively for eligibility.
For the remaining usable logins the CLI SHALL suggest one vercel.json
`ignoreCommand` that exits 0 (skips the build) only when [`VERCEL_ENV`](../../../docs/ORACLE.md) is `preview` and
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
If any list entry is unreadable, omit these suggestions and explain on stderr when suggestions were withheld.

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
- **WHEN** a billed standard build is followed by a switch with `machineSelectionType` `fixed`
- **THEN** no machine fix is suggested

### Requirement: Addresses, never saves
Each fix SHALL be worded as the builds it addresses, never as guaranteed savings, and the CLI SHALL say that fixes may
overlap and are never applied by buildbill.

#### Scenario: Wording
- **WHEN** any fix is printed
- **THEN** its line contains "addresses" and the Fixes section ends with the note that buildbill changes nothing

### Requirement: Pull-request-only previews first
For billed previews with `gitSource.type` equal to `github` or `gitlab`, by bots or coding agents or on eligible branches without production builds in the project,
the CLI SHALL suggest “Only build previews for pull requests” first, before narrower login and branch rules.
One line SHALL give Deployments > Configuration > Ignored Build Step > Behavior, GitHub/GitLab only,
and "up to" the build count, CPU minutes and cost because PR state is unavailable. Count each qualifying
preview once before ranking limits.

#### Scenario: Overlapping previews
- **WHEN** one GitHub bot preview on a feature branch and one GitLab human preview on another feature branch are billed
- **THEN** the preset addresses up to two builds, followed by the login and branch alternatives

#### Scenario: Protected branch
- **WHEN** the only preview is human and its branch has a production build or unreadable target in the same project
- **THEN** no preset is suggested

### Requirement: Fixed Turbo
When all billed builds in a project explicitly ran on fixed Turbo (30 vCPU) and the window shows no elastic switch,
the CLI SHALL suggest trying fixed enhanced (8 vCPU), name the project, report its Turbo build count, CPU minutes
and cost and warn that builds may take longer. Missing machine evidence is unavailable.
Resolve a name without an ID to its unique matching project ID in the window. If billed evidence or an elastic switch could belong to several IDs, skip fixed Turbo advice for all matches.

#### Scenario: No switch
- **WHEN** two billed fixed Turbo builds used 60 CPU minutes with no switch
- **THEN** one enhanced suggestion addresses those two builds, 60 CPU minutes and $0.21

#### Scenario: Selection unavailable
- **WHEN** a Turbo build lacks a selection type
- **THEN** it does not qualify as fixed Turbo
