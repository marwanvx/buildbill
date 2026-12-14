# Spec Delta

## Purpose
Attributes the window's billed CPU and cost to branches, authors, actor kinds, projects, targets and build machines,
with every breakdown reconciling to the window total.

## MODIFIED Requirements

### Requirement: Breakdowns
The CLI SHALL group billed CPU and cost by branch, author, actor kind, project, target and machine.
Per docs/ORACLE.md (OpenAPI), use `<project>/<gitSource.ref>` for branches, `name` then `projectId` then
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
