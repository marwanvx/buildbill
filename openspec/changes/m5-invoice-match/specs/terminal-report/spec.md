# Spec Delta

## Purpose
Defines how the terminal output is laid out and colored, so the fix and the total come first and the output stays
readable when piped.

## ADDED Requirements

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
