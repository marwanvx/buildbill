# waste-signals Specification

## Purpose

Points at billed builds that produced nothing usable and at changes of build machine that raised the cost per build.

## Requirements

### Requirement: Failed and canceled builds
The CLI SHALL list the count, CPU minutes and cost of billed builds whose `readyState` (detail, OpenAPI enum) is
`ERROR` or `CANCELED`.

#### Scenario: Canceled build still billed
- **WHEN** a build with `cpuTimeForBilling` 60,000 has `readyState` `CANCELED`
- **THEN** the failed-or-canceled line counts 1 build and 1.0 CPU minutes

### Requirement: Superseded preview builds
The CLI SHALL count a billed build as superseded when its target is neither unreadable nor `production`, it has a branch, and another
deployment of the same project and branch was created after it but before its `ready` time (detail). A build without
`ready` is never superseded.

#### Scenario: Agent pushes twice
- **WHEN** build A on branch `feat` became ready at t=10 min and build B on `feat` of the same project was created at t=5 min
- **THEN** A counts as superseded and B does not

#### Scenario: Production is never superseded
- **WHEN** the same timing happens on `target` `production`
- **THEN** no build counts as superseded

### Requirement: Machine switches
For each project, the CLI SHALL order its builds that have `resourceConfig.buildMachine` by `createdAt` and print every
change of `purchaseType` or `cores`: the project, the date, from and to (as the Vercel CLI inspect shows a machine),
and whether the new machine's `machineSelectionType` is `elastic`. Builds without machine data are skipped, never
assumed unchanged.

#### Scenario: Elastic move to enhanced
- **WHEN** a project's builds use `standard` 4 cores and then `enhanced` 12 cores with `machineSelectionType` `elastic`
- **THEN** the output shows one switch for that project, from standard (4 cores) to enhanced (12 cores), marked as selected by Vercel

#### Scenario: Same machine
- **WHEN** every build of a project uses the same machine
- **THEN** no switch is printed for it
