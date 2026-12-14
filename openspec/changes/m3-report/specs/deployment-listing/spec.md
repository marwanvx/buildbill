# Spec Delta

## ADDED Requirements

### Requirement: Team shown by slug
When requests are scoped to a team id, the CLI SHALL print the team's `slug` from `GET /v2/teams/{teamId}` (as the Vercel
CLI get-team-by-id-or-slug reads it) in the scope line; when that request fails or has no slug it SHALL print the id
and continue.

#### Scenario: Saved team
- **WHEN** config.json holds `currentTeam` `team_123` and the team endpoint answers slug `acme`
- **THEN** the scope line names team acme

#### Scenario: Team lookup fails
- **WHEN** the team endpoint answers 500 after retries
- **THEN** the scope line names team team_123 and the run exits 0
