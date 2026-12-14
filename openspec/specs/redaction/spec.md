# redaction Specification

## Purpose

Lets a team share a report publicly without exposing team, project, branch or people names.

## Requirements

### Requirement: Stable placeholders
With `--redact` the CLI SHALL replace every team, project, branch and login name in the terminal, JSON and card output
with a placeholder (`team`, `project-N`, `branch-N`, `login-N`), numbered by CPU order, the same name always getting
the same placeholder within one run. Deployment ids SHALL be omitted. Numbers, actor kinds, targets and machines stay.

#### Scenario: Branch names hidden
- **WHEN** the window holds builds on `customer-acme-migration` and the user runs `buildbill --redact` and `buildbill --redact --json`
- **THEN** neither output contains `customer-acme-migration` and both show `branch-1` with the same CPU

#### Scenario: Fix text redacted
- **WHEN** a branch fix is printed with `--redact`
- **THEN** its `deploymentEnabled` object uses the placeholders

#### Scenario: Totals unchanged
- **WHEN** the same window is reported with and without `--redact`
- **THEN** every CPU and money figure is identical
