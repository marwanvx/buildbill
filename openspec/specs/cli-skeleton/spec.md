# cli-skeleton Specification

## Purpose

The buildbill command line: version, help and running with `npx buildbill` on every supported OS and Node version.

## Requirements

### Requirement: Version and help
The CLI SHALL print its version with `--version` and usage with `--help`, exiting 0.

#### Scenario: Version
- **WHEN** the user runs `buildbill --version`
- **THEN** it prints the package.json version and exits 0

### Requirement: Runs with npx and no install
The published package SHALL run with `npx buildbill` on Node 22, 24 and 26 on Linux, macOS and Windows.

#### Scenario: Packed tarball
- **WHEN** CI installs the packed tarball in a clean directory and runs `npx buildbill --version`
- **THEN** it prints the version on every OS and Node version in the matrix
