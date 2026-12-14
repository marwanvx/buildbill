# Spec Delta

## MODIFIED Requirements

### Requirement: Token discovery
Without `--api` the CLI SHALL use the token from VERCEL_TOKEN, else the token the Vercel CLI stored after
`vercel login` (location ported from the pinned Vercel CLI for Linux, macOS and Windows). With `--api` the CLI
SHALL use only a nonblank VERCEL_TOKEN and SHALL never use auth.json or the OS keyring for authentication.
The CLI SHALL never accept a token as a command-line argument.

#### Scenario: No token
- **WHEN** no `--api` is given and neither VERCEL_TOKEN nor a saved token exists
- **THEN** the CLI exits with code 2 and tells the user to run `vercel login` or set VERCEL_TOKEN

#### Scenario: Token from the Vercel CLI
- **WHEN** no `--api` is given, VERCEL_TOKEN is unset and the Vercel CLI auth file holds a token
- **THEN** requests to the mocked default API carry that token

#### Scenario: Custom API without an explicit token
- **WHEN** `--api` is given and VERCEL_TOKEN is unset or blank, even with a saved login
- **THEN** the CLI makes no request, exits 2 and prints "--api needs VERCEL_TOKEN set for that server; your saved Vercel login is never sent to a custom API" on stderr

#### Scenario: Custom API with an explicit token
- **WHEN** `--api` is given with both VERCEL_TOKEN and a saved token
- **THEN** requests carry only the environment token
