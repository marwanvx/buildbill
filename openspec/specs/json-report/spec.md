# json-report Specification

## Purpose

Gives scripts and dashboards the full report as one stable JSON object, with exact integer numbers.

## Requirements

### Requirement: One JSON object on stdout
With `--json` the CLI SHALL write exactly one JSON object to stdout and nothing else; errors SHALL go to stderr with the
same exit codes as the terminal output, and stdout SHALL then be empty.

#### Scenario: Parsable output
- **WHEN** the user runs `buildbill --json` against the mixed-coverage fixtures
- **THEN** stdout parses with `JSON.parse` and exit code is 0

#### Scenario: Error with --json
- **WHEN** the token is rejected with HTTP 401
- **THEN** stdout is empty, stderr holds the message and exit code is 1

### Requirement: Contents
The object SHALL hold `schemaVersion` 1, the buildbill version, scope, window (UTC days), coverage counts, the price
in micro-dollars per CPU minute with its source URL, the total, all rows of the six breakdowns, the waste signals with
deployment ids, machine switches and fixes. CPU SHALL be integer `cpuMs` and money integer `microUsd`.

#### Scenario: Golden build
- **WHEN** the window holds only the golden build (720,000 CPU ms)
- **THEN** `total.cpuMs` is 720000 and `total.microUsd` is 42000

#### Scenario: All rows
- **WHEN** a breakdown has 8 keys
- **THEN** its JSON rows hold all 8 keys plus any "unavailable" row, with no "more" row

### Requirement: Missing stays missing
A value unavailable in the data SHALL be `null` in the JSON, never a guessed value or an empty string.

#### Scenario: No branch
- **WHEN** a build has no `gitSource.ref`
- **THEN** its branch row has `"key": null` and `"kind": "unavailable"`
