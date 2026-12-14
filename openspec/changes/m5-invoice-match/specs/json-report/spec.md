# Spec Delta

## ADDED Requirements

### Requirement: Dashboard and machine fixes
The JSON report SHALL put a qualifying `pullRequestOnly` fix first, with the dashboard label in `config.preset`,
its JSON-quoted label in `snippet` and upper bounds in `builds`, `cpuMs` and `microUsd`. A fixed Turbo suggestion
SHALL use `buildMachine` with `config.machine` set to `enhanced` and `config.from` set to `turbo`.

#### Scenario: Agent preview
- **WHEN** the only billed build is a cursoragent preview using 480000 CPU ms
- **THEN** the first fix is `pullRequestOnly` with 1 build, 480000 CPU ms and 28000 micro-dollars, followed by `ignoreCommand`
