# Spec Delta

## ADDED Requirements

### Requirement: Pull-request-only previews first
For billed previews by bots or coding agents or on eligible branches without production builds in the project,
the CLI SHALL suggest “Only build previews for pull requests” first, before narrower login and branch rules.
One line SHALL give Deployments > Configuration > Ignored Build Step > Behavior, GitHub/GitLab only,
and "up to" the build count, CPU minutes and cost because PR state is unavailable. Count each qualifying
preview once before ranking limits.

#### Scenario: Overlapping previews
- **WHEN** one bot preview on a feature branch and one human preview on another feature branch are billed
- **THEN** the preset addresses up to two builds, followed by the login and branch alternatives

#### Scenario: Protected branch
- **WHEN** the only preview is human and its branch has a production build or unreadable target in the same project
- **THEN** no preset is suggested

### Requirement: Fixed Turbo
When all billed builds in a project explicitly ran on fixed Turbo (30 vCPU) and the window shows no elastic switch,
the CLI SHALL suggest trying fixed enhanced (8 vCPU), name the project, report its Turbo build count, CPU minutes
and cost and warn that builds may take longer. Missing machine evidence is unavailable.

#### Scenario: No switch
- **WHEN** two billed fixed Turbo builds used 60 CPU minutes with no switch
- **THEN** one enhanced suggestion addresses those two builds, 60 CPU minutes and $0.21

#### Scenario: Selection unavailable
- **WHEN** a Turbo build lacks a selection type
- **THEN** it does not qualify as fixed Turbo

## MODIFIED Requirements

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
