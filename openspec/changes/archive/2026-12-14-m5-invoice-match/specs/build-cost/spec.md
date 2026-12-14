# Spec Delta

## Purpose
Turns each deployment's billing fields into billed CPU time and money, and prints the window's total with its coverage.

## MODIFIED Requirements

### Requirement: Billed CPU per build
The CLI SHALL take a build's billed CPU time only from `duration.cpuTimeForBilling` of `GET /v13/deployments/{idOrUrl}`
(docs/ORACLE.md, Vercel CLI inspect row), in whole milliseconds. A loaded detail without usable billed CPU is "unavailable".
A failed detail counts separately as "failed". Neither contributes CPU or money. The CLI SHALL never estimate CPU from `timeForBilling`, cores or timestamps.

#### Scenario: Golden build
- **WHEN** a deployment's detail is the inspect fixture with `cpuTimeForBilling` 720,000
- **THEN** the build counts 12.0 CPU minutes

#### Scenario: Billing data missing
- **WHEN** a deployment's detail has `timeForBilling` and `cores` but no `cpuTimeForBilling`
- **THEN** the build adds 0 CPU minutes and $0.00 and is counted as unavailable
