# Spec Delta

## Purpose
Collects every deployment of one Vercel scope in a billing window, with the billing fields Vercel reports for each,
and states how many had billing data.

## MODIFIED Requirements

### Requirement: Billing fields per deployment
Unless persistent rate limiting stops further requests, the CLI SHALL read each counted deployment once
with `GET /v13/deployments/{uid}` and take its billing fields as
the pinned Vercel CLI inspect command does; a loaded detail without `duration.cpuTimeForBilling` is "unavailable",
never estimated from other fields.

#### Scenario: Billing data present
- **WHEN** a deployment's detail is the inspect fixture with `cpuTimeForBilling` 720,000
- **THEN** it counts as having billing data

#### Scenario: Billing data missing
- **WHEN** a deployment's detail lacks `duration.cpuTimeForBilling` (inspect fixture with seconds only)
- **THEN** it counts as unavailable and the run still exits 0

#### Scenario: Failed detail
- **WHEN** a detail request returns 403 or 404, exhausts retries or yields an unreadable response
- **THEN** the deployment counts as failed and the run still exits 0

#### Scenario: Persistent rate limiting
- **WHEN** three consecutive detail requests finish with HTTP 429 after retries
- **THEN** the CLI stops starting detail requests, counts skipped deployments as failed, warns once on stderr about partial coverage and exits 0

### Requirement: Coverage line
The CLI SHALL print the scope, the window, the deployment count and separate counts for deployments with billing data,
without billing data and with failed detail loads. These counts SHALL sum to the deployment count.

#### Scenario: Mixed coverage
- **WHEN** the window holds 3 deployments and one lacks billing data
- **THEN** the output says 2 of 3 deployments had billing data and 1 was without billing data, and exits 0

#### Scenario: Empty window
- **WHEN** the list holds no deployment in the window
- **THEN** the output says no deployments were found in the window for the scope, and exits 0
