# Spec Delta

## ADDED Requirements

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
