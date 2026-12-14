# build-cost Specification

## Purpose

Turns each deployment's billing fields into billed CPU time and money, and prints the window's total with its coverage.

## Requirements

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

### Requirement: Price and money
The CLI SHALL price CPU time at one constant, $0.0035 per CPU minute (3,500 micro-dollars; docs/ORACLE.md pricing row),
compute money in integer micro-dollars from integer CPU milliseconds (rounded half up to a micro-dollar), and print
dollars with cents. Every printed money figure SHALL be labelled an estimate at that price, before included usage or
credits.

#### Scenario: Golden cost
- **WHEN** the window holds only the golden build (720,000 CPU ms)
- **THEN** the total reads 12.0 CPU minutes and $0.04, and names the price $0.0035 per CPU minute

#### Scenario: Integer money
- **WHEN** builds hold arbitrary non-negative integer `cpuTimeForBilling` values (property test)
- **THEN** every computed money figure is a non-negative integer number of micro-dollars

### Requirement: Window total
The CLI SHALL print the window's total billed CPU minutes and cost on the line after the coverage line, stating how
many builds it covers ("2 of 3 builds had billing data").

#### Scenario: Mixed coverage total
- **WHEN** the window holds the golden build, the `server-cpu-value-only` build with `cpuTimeForBilling` 120,000 and one without billing data
- **THEN** the total reads 14.0 CPU minutes for 2 of 3 builds, and exits 0

#### Scenario: Nothing billed
- **WHEN** no deployment in the window has billing data
- **THEN** the output prints the coverage line, says no billing data was available, prints no total or breakdown, and exits 0
