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
