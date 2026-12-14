# cost-breakdown Specification

## Purpose

Attributes the window's billed CPU and cost to branches, authors, actor kinds, projects, targets and build machines,
with every breakdown reconciling to the window total.

## Requirements

### Requirement: Breakdowns
The CLI SHALL group billed CPU and cost by branch, author, actor kind, project, target and machine.
Per docs/ORACLE.md (OpenAPI), use `<project>/<gitSource.ref>` for branches, `name` unless shared by multiple project IDs in the window, then `projectId` then
"unavailable" for projects, and `attribution.gitUser.login` then `creator.githubLogin` then `creator.username`
for authors. Use `target` (null or absent means "preview") and `resourceConfig.buildMachine` fields
`purchaseType` and `cores` for machines.

#### Scenario: Shared ref
- **WHEN** four projects each have billed builds on `main`
- **THEN** the branch breakdown groups their CPU into four separate project-qualified rows

#### Scenario: Six breakdowns
- **WHEN** the window holds billed builds of project `web` with `target` null
- **THEN** the output prints the branch, author, actor, project, target and machine breakdowns, with a `web` project row and a "preview" target row

### Requirement: Missing attributes
A build whose breakdown attribute is missing or wrong-typed SHALL go to that breakdown's "unavailable" row, never to a
guessed value.

#### Scenario: Branch breakdown
- **WHEN** two billed builds without a project name or ID have `gitSource.ref` `main` and one has no `gitSource`
- **THEN** the branch breakdown has an `unavailable/main` row with both builds' CPU and an "unavailable" row with the third

### Requirement: Top rows
Each breakdown SHALL print at most 5 rows, then one "N more" row, then the total.

#### Scenario: Top rows
- **WHEN** a breakdown has more than 5 rows
- **THEN** it prints the 5 rows with the most CPU (ties by name), one "N more" row with the rest, and the total

### Requirement: Reconciliation
Every breakdown SHALL sum, in integer CPU milliseconds, to the window total, and the CLI SHALL print that total under
each breakdown. A run whose sums differ SHALL fail with exit 1 rather than print a wrong breakdown.

#### Scenario: Sums match
- **WHEN** builds carry random, missing or wrong-typed attribution fields (property test)
- **THEN** each of the six breakdowns sums to the window total CPU milliseconds

### Requirement: Actor kind
The CLI SHALL classify each billed build, first match wins, from documented deployment fields only:
coding agent (`gitSource.type` `cursor-origin`, `source` `v0-web`, or a login on the coding-agent list);
bot (`attribution.gitUser.type` `Bot`, a login ending in `[bot]`, or `creator.type` `app`, `integration`, `system`);
human (any other `attribution.gitUser`, or `creator.type` `user`); else unknown.

#### Scenario: Dependabot
- **WHEN** a billed build's `attribution.gitUser.login` is `dependabot[bot]`
- **THEN** it counts as a bot

#### Scenario: Cursor agent
- **WHEN** a billed build's `gitSource.type` is `cursor-origin`
- **THEN** it counts as a coding agent

#### Scenario: No attribution
- **WHEN** a billed build has no `attribution`, `creator.type` or `source`
- **THEN** it counts as unknown

### Requirement: Coding-agent list
The coding-agent logins SHALL live in one list where each login names the public page showing that agent commits under it.

#### Scenario: Sourced logins
- **WHEN** the coding-agent list is read
- **THEN** every entry has a login and an https source URL
