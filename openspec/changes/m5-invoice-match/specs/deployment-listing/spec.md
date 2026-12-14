# Spec Delta

## Purpose
Collects every deployment of one Vercel scope in a billing window, with the billing fields Vercel reports for each,
and states how many had billing data.

## MODIFIED Requirements

### Requirement: Billing window
The CLI SHALL accept `--since` and `--until` as Pacific Time dates (America/Los_Angeles, YYYY-MM-DD, both days inclusive)
and print the window it used. It SHALL use local midnight through the millisecond before the next local midnight,
defaulting the end to now and the start to midnight 29 calendar dates before the end date.

#### Scenario: Default window
- **WHEN** the user runs `buildbill` with no window flags against the mock API
- **THEN** the deployment list request asks for deployments created from Pacific midnight 29 dates before today through now, and the output names that window

#### Scenario: Invalid window
- **WHEN** `--since` is not a YYYY-MM-DD date, or is later than `--until`
- **THEN** the CLI exits 2 with a usage message and makes no request

#### Scenario: Daylight saving changes
- **WHEN** both flags specify 2026-03-08 or both specify 2026-11-01
- **THEN** the window covers 23 or 25 hours respectively
