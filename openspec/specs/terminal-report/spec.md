# terminal-report Specification

## Purpose

Defines how the terminal output is laid out and colored, so the fix and the total come first and the output stays
readable when piped.

## Requirements

### Requirement: Section order
The CLI SHALL print the scope and dates labelled "(Pacific Time)", optional retention warning,
coverage, total, peak day, Fixes, six breakdowns, waste
signals, machine switches and estimate note in that order. Fixes SHALL print "none" when no fix applies.
With `--demo` the CLI SHALL precede these sections with a line identifying sample data from the Vercel CLI's test
fixtures and Vercel's OpenAPI schema and print the same plain text as `pnpm demo` and the README.

#### Scenario: Fixes before breakdowns
- **WHEN** a window holds a billed preview build by `dependabot[bot]`
- **THEN** the Fixes section appears after the total line and before "By branch:"

#### Scenario: No fix applies
- **WHEN** every billed build is a production build on a fixed standard machine
- **THEN** the Fixes section prints "none"

#### Scenario: Peak CPU
- **WHEN** any build has billing data
- **THEN** one "Peak day: <date>, X CPU minutes" line identifies the earliest Pacific date with the largest billed CPU sum

#### Scenario: Demo on a terminal
- **WHEN** a user runs `buildbill --demo` on a color terminal
- **THEN** stdout matches the README demo block including the sample data label

### Requirement: Color only on a terminal
The CLI SHALL color output only when stdout is a TTY, `NO_COLOR` is unset and `--json` is not given; otherwise the
output SHALL contain no escape sequences.

#### Scenario: Piped output
- **WHEN** stdout is not a TTY
- **THEN** the output contains no ESC character

#### Scenario: NO_COLOR
- **WHEN** stdout is a TTY and `NO_COLOR=1`
- **THEN** the output contains no ESC character

### Requirement: Retention warning
The terminal SHALL warn once that new Pro teams keep deployments for 30 days by default and older builds may be
missing if and only if the report is not a demo and the start is more than 30 elapsed days before now.

#### Scenario: Historical report
- **WHEN** a window starts 31 days ago and has no deployments
- **THEN** the warning still appears

#### Scenario: Offline sample
- **WHEN** a user runs `buildbill --demo` more than 30 days after the sample window
- **THEN** the retention warning is omitted

### Requirement: Coverage counts
For a nonempty window the CLI SHALL print the deployment count followed by the counts that had billing data,
were without billing data and failed to load, in that order, omitting zero counts. Unreadable list entries
SHALL be reported separately when present.

#### Scenario: All three outcomes
- **WHEN** one deployment has billed CPU, one lacks it and one detail fails to load
- **THEN** the line reads "3 deployments; 1 had billing data, 1 without billing data, 1 failed to load."

#### Scenario: Only failed requests
- **WHEN** all 20 details fail to load
- **THEN** the line reads "20 deployments; 20 failed to load."
