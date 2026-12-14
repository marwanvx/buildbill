# Spec Delta

## Purpose
Keep the sample report identifiable and reproducible.

## MODIFIED Requirements

### Requirement: Section order
The CLI SHALL print, in this order: the scope line, the coverage line, the total, Fixes, the six breakdowns, waste
signals, machine switches and the estimate note. Fixes SHALL print "none" when no fix applies.
With `--demo` the CLI SHALL precede these sections with a line identifying sample data from the Vercel CLI's test
fixtures and Vercel's OpenAPI schema and print the same plain text as `pnpm demo` and the README.

#### Scenario: Fixes before breakdowns
- **WHEN** a window holds a billed preview build by `dependabot[bot]`
- **THEN** the Fixes section appears after the total line and before "By branch:"

#### Scenario: No fix applies
- **WHEN** every billed build is a production build on a fixed machine
- **THEN** the Fixes section prints "none"

#### Scenario: Demo on a terminal
- **WHEN** a user runs `buildbill --demo` on a color terminal
- **THEN** stdout matches the README demo block including the sample data label
