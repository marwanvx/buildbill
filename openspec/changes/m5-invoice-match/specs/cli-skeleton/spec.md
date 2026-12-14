# Spec Delta

## MODIFIED Requirements

### Requirement: Version and help
The CLI SHALL print its version with `--version` and usage with `--help`, exiting 0.
Usage SHALL state that `--api` requires a nonempty VERCEL_TOKEN for that server and never uses the saved login.

#### Scenario: Version
- **WHEN** the user runs `buildbill --version`
- **THEN** it prints the package.json version and exits 0

#### Scenario: Custom API help
- **WHEN** the user runs `buildbill --help` without credentials
- **THEN** usage explains the custom API token restriction and the CLI exits 0
