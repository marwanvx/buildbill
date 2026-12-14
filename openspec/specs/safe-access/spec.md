# safe-access Specification

## Purpose

How buildbill reaches Vercel: token discovery like the Vercel CLI, GET-only requests, no secret in any output, and parsing that survives response drift.

## Requirements

### Requirement: Token discovery
The CLI SHALL use the token from VERCEL_TOKEN, else the token the Vercel CLI stored after `vercel login` (location ported from the pinned Vercel CLI for Linux, macOS and Windows), and SHALL never accept a token as a command-line argument.

#### Scenario: No token
- **WHEN** neither VERCEL_TOKEN nor a Vercel CLI auth file exists
- **THEN** the CLI exits with code 2 and tells the user to run `vercel login` or set VERCEL_TOKEN

#### Scenario: Token from the Vercel CLI
- **WHEN** VERCEL_TOKEN is unset and the Vercel CLI auth file holds a token
- **THEN** requests to the mock API carry that token

### Requirement: Read-only access
The HTTP client SHALL send only GET requests to Vercel.

#### Scenario: Non-GET attempt
- **WHEN** code asks the client for any method other than GET
- **THEN** it throws before any network call, and a test proves it

### Requirement: Secret never printed
The token SHALL never appear in terminal output, JSON output, error messages or logs.

#### Scenario: Canary token
- **WHEN** the CLI runs every command and error path with a canary token against the mock API
- **THEN** no captured output contains the canary

### Requirement: Shape drift does not crash
Responses SHALL be parsed at the boundary; unknown fields are kept, and missing or wrong-typed optional fields become "unavailable".

#### Scenario: Random drift
- **WHEN** property tests remove, null, retype or add fields in oracle fixtures
- **THEN** parsing never throws and marks the affected values unavailable
