# Spec Delta

## Purpose
The buildbill command line: version, help and running with `npx buildbill` on every supported OS and Node version.

## MODIFIED Requirements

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
