# Spec Delta

## Purpose
Gives scripts and dashboards the full report as one stable JSON object, with exact integer numbers.

## MODIFIED Requirements

### Requirement: Contents
The object SHALL hold `schemaVersion` 1, buildbill version, scope, UTC window days, coverage counts, price per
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
