# Spec Delta

## Purpose
Gives scripts and dashboards the full report as one stable JSON object, with exact integer numbers.

## MODIFIED Requirements

### Requirement: Contents
The object SHALL hold `schemaVersion` 1, buildbill version, scope, Pacific Time window days, coverage counts, price per
CPU minute in micro-dollars with source URL, total, all rows of six breakdowns with project-qualified branch
keys, waste signals with deployment ids, machine switches and fixes. CPU SHALL be integer `cpuMs` and money
integer `microUsd`. Coverage SHALL include integer `failed` for unloaded details, even when zero.

#### Scenario: Golden build
- **WHEN** the window holds only the golden build (720,000 CPU ms)
- **THEN** `total.cpuMs` is 720000 and `total.microUsd` is 42000

#### Scenario: All rows
- **WHEN** a breakdown has 8 keys
- **THEN** its JSON rows hold all 8 keys plus any "unavailable" row, with no "more" row

#### Scenario: Coverage and branch keys
- **WHEN** a billed build on `web/main` is listed alongside a detail missing CPU and one failed request
- **THEN** the branch key is `web/main` and `coverage.withBilling`, `coverage.unavailable` and `coverage.failed` are each 1

## ADDED Requirements

### Requirement: Pacific daily totals
The window SHALL keep YYYY-MM-DD `since` and `until`, label `timeZone` as "Pacific Time" and include inclusive epoch
milliseconds `sinceMs` and `untilMs`. The top-level `days` SHALL list every Pacific creation date in order with
`date`, readable `builds`, `withBilling`, billed `cpuMs` and `microUsd` priced on the day's CPU sum.

#### Scenario: Gap between builds
- **WHEN** only the first and last dates of a three-day window have deployments
- **THEN** the middle entry has zero counts and amounts and daily CPU milliseconds sum to `total.cpuMs`

### Requirement: Dashboard and machine fixes
The JSON report SHALL put a qualifying `pullRequestOnly` fix first, with the dashboard label in `config.preset`,
its JSON-quoted label in `snippet` and upper bounds in `builds`, `cpuMs` and `microUsd`. A fixed Turbo suggestion
SHALL use `buildMachine` with `config.machine` set to `enhanced` and `config.from` set to `turbo`.

#### Scenario: Agent preview
- **WHEN** the only billed build is a cursoragent preview using 480000 CPU ms
- **THEN** the first fix is `pullRequestOnly` with 1 build, 480000 CPU ms and 28000 micro-dollars, followed by `ignoreCommand`

### Requirement: Demo provenance
Only with `--demo --json` the report SHALL include a top-level `demo` string identifying the sample data sources.
The sample report SHALL omit the deployment retention warning.

#### Scenario: Redacted sample
- **WHEN** a user runs `buildbill --demo --json --redact`
- **THEN** the single JSON object identifies the Vercel CLI test fixtures and OpenAPI schema, uses placeholder names and has no retention warning
