# Spec Delta

## Purpose
Keep demo runs independent of credentials and the network.

## MODIFIED Requirements

### Requirement: Token discovery
For live reports the CLI SHALL use the token from VERCEL_TOKEN, else the token the Vercel CLI stored after `vercel login` (location ported from the pinned Vercel CLI for Linux, macOS and Windows), and SHALL never accept a token as a command-line argument. With `--demo` the CLI SHALL skip token and saved team discovery and make no network requests.

#### Scenario: No token
- **WHEN** a live report is requested and neither VERCEL_TOKEN nor a Vercel CLI auth file exists
- **THEN** the CLI exits with code 2 and tells the user to run `vercel login` or set VERCEL_TOKEN

#### Scenario: Token from the Vercel CLI
- **WHEN** VERCEL_TOKEN is unset and the Vercel CLI auth file holds a token
- **THEN** requests to the mock API carry that token

#### Scenario: Offline sample
- **WHEN** a user runs `buildbill --demo`
- **THEN** the CLI reads no token, auth file, keyring or saved team and sends no network requests
