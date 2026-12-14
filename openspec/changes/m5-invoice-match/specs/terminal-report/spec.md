# Spec Delta

## MODIFIED Requirements

### Requirement: Section order
The CLI SHALL print, in this order: the scope line, the coverage line, the total, Fixes, the six breakdowns, waste
signals, machine switches and the estimate note. Fixes SHALL print "none" when no fix applies.

#### Scenario: Fixes before breakdowns
- **WHEN** a window holds a billed preview build by `dependabot[bot]`
- **THEN** the Fixes section appears after the total line and before "By branch:"

#### Scenario: No fix applies
- **WHEN** every billed build is a production build on a fixed standard machine
- **THEN** the Fixes section prints "none"
