# Spec Delta

## Purpose
Let users try the packaged CLI before signing in.

## ADDED Requirements

### Requirement: Offline demo
The CLI SHALL list `--demo` in help and run it using a local fetch implementation. The package SHALL include
only the required oracle fixtures with their source fields intact. The demo SHALL support `--json`, `--redact`
and `--card` together or separately.

#### Scenario: Packed demo
- **WHEN** CI installs the packed CLI and runs `npx --no-install buildbill --demo` with an empty HOME and no VERCEL_TOKEN
- **THEN** it prints the sample report and exits 0

#### Scenario: Combined output
- **WHEN** a user runs `buildbill --demo --redact --json --card sample.png`
- **THEN** stdout holds a redacted JSON report and sample.png holds the share card

#### Scenario: Fixed inputs
- **WHEN** a user combines `--demo` with any of `--api`, `--team`, `--since` or `--until`
- **THEN** the CLI exits 2 with "--demo uses fixed sample data" on stderr
