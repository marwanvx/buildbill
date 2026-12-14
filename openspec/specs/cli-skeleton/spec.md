# cli-skeleton Specification

## Purpose

The buildbill command line: version, help and running with `npx buildbill` on every supported OS and Node version.

## Requirements

### Requirement: Version and help
The CLI SHALL print its version with `--version` and usage with `--help`, exiting 0. Help SHALL explain inclusive Pacific dates and the default bounds.
Usage SHALL state that `--api` requires a nonempty VERCEL_TOKEN for that server and never uses the saved login.

#### Scenario: Version
- **WHEN** the user runs `buildbill --version`
- **THEN** it prints the package.json version and exits 0

#### Scenario: Window help
- **WHEN** the user runs `buildbill --help`
- **THEN** both date flags name Pacific Time and describe their defaults

#### Scenario: Custom API help
- **WHEN** the user runs `buildbill --help` without credentials
- **THEN** usage explains the custom API token restriction and the CLI exits 0

### Requirement: Runs with npx and no install
The published package SHALL run with `npx buildbill` on Node 22, 24 and 26 on Linux, macOS and Windows.

#### Scenario: Packed tarball
- **WHEN** CI installs the packed tarball in a clean directory and runs `npx buildbill --version`
- **THEN** it prints the version on every OS and Node version in the matrix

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
