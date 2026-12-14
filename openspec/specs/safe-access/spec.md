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

### Requirement: Retry like the Vercel CLI
The HTTP client SHALL retry as the pinned Vercel CLI client does (async-retry, 3 retries): a 5xx or a network error
after async-retry's backoff, a response carrying Retry-After after that wait plus the CLI's random skew and the
backoff; any other 4xx and a timeout fail at once.

#### Scenario: Server error then success
- **WHEN** the mock API answers 503 once and then 200
- **THEN** the request succeeds on the second attempt after one backoff wait

#### Scenario: Server error every time
- **WHEN** the mock API answers 500 to every attempt
- **THEN** the request fails after 4 attempts with an error naming HTTP 500

#### Scenario: Client error
- **WHEN** the mock API answers 404
- **THEN** the request fails at once with no retry
