# terminal-report Specification

## Purpose

Defines how the terminal output is laid out and colored, so the fix and the total come first and the output stays
readable when piped.

## Requirements

### Requirement: Section order
The CLI SHALL print, in this order: the scope line, the coverage line, the total, Fixes, the six breakdowns, waste
signals, machine switches and the estimate note. Fixes SHALL print "none" when no fix applies.

#### Scenario: Fixes before breakdowns
- **WHEN** a window holds a billed preview build by `dependabot[bot]`
- **THEN** the Fixes section appears after the total line and before "By branch:"

#### Scenario: No fix applies
- **WHEN** every billed build is a production build on a fixed machine
- **THEN** the Fixes section prints "none"

### Requirement: Color only on a terminal
The CLI SHALL color output only when stdout is a TTY, `NO_COLOR` is unset and `--json` is not given; otherwise the
output SHALL contain no escape sequences.

#### Scenario: Piped output
- **WHEN** stdout is not a TTY
- **THEN** the output contains no ESC character

#### Scenario: NO_COLOR
- **WHEN** stdout is a TTY and `NO_COLOR=1`
- **THEN** the output contains no ESC character
