# redaction Specification

## Purpose

Lets a team share a report publicly without exposing team, project, branch or people names.

## Requirements

### Requirement: Stable placeholders
With `--redact` the CLI SHALL hide names in terminal, JSON and card output using `team`, `project-N`, `branch-N`
and `login-N`, stable within a run and numbered by CPU order. Branch rows SHALL use `project-N/branch-N`
with a distinct branch number per project ID and ref across renames, using the name when no ID is known, retaining "unavailable" for a missing project.
Deployment ids SHALL be omitted. Numbers, actor kinds, targets and machines stay.

#### Scenario: Branch names hidden
- **WHEN** the window holds builds on `customer-acme-migration` and the user runs `buildbill --redact` and `buildbill --redact --json`
- **THEN** neither output contains `customer-acme-migration` and both show `branch-1` with the same CPU

#### Scenario: Fix text redacted
- **WHEN** a branch fix is printed with `--redact`
- **THEN** its `deploymentEnabled` object uses the placeholders

#### Scenario: Totals unchanged
- **WHEN** the same window is reported with and without `--redact`
- **THEN** every CPU and money figure is identical

#### Scenario: Shared branch name
- **WHEN** two projects have a branch named `main`
- **THEN** each gets a distinct branch placeholder reused in that project's fixes
