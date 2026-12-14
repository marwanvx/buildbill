# Spec Delta

## Purpose
Ships buildbill on npm with a README that shows real output and a way for users to report whether totals match their invoice.

## ADDED Requirements

### Requirement: Package contents
The published tarball SHALL contain only the built CLI (dist, including the bundled font), README.md, LICENSE and
package.json, and SHALL declare repository, homepage and bugs URLs and the MIT licence.

#### Scenario: Pack list
- **WHEN** CI runs `pnpm pack --dry-run`
- **THEN** every listed file is under dist/ or is README.md, LICENSE or package.json, and LICENSE is listed

### Requirement: README demo matches the CLI
The README SHALL show a terminal report and share card produced by the CLI from oracle fixtures only, and a test SHALL
fail when the README block differs from the CLI's current output.

#### Scenario: Stale demo
- **WHEN** the terminal output changes and README.md is not regenerated
- **THEN** `pnpm test` fails naming README.md

### Requirement: Publish only from a matching version tag with provenance
The release workflow SHALL publish only when the pushed tag equals `v` followed by the package.json version, after
the CI checks pass, with an npm provenance attestation and no stored npm token.

#### Scenario: Mismatched tag
- **WHEN** tag `v0.2.0` is pushed while package.json says 0.1.0
- **THEN** the workflow fails before `npm publish`

#### Scenario: Provenance
- **WHEN** `v0.1.0` is published
- **THEN** `npm view buildbill@0.1.0` shows a provenance attestation linked to the workflow run

### Requirement: Invoice-match form
The repository SHALL offer an issue form "Does buildbill match your invoice?" whose required fields are the billing
window, the coverage line, the estimated total and the invoice amount, and which asks the reporter to use `--redact`.

#### Scenario: Required fields
- **WHEN** a user opens the form without filling the invoice amount
- **THEN** GitHub refuses to submit it
