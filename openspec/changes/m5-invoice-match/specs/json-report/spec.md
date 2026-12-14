# Spec Delta

## Purpose
Identify sample data in machine-readable output.

## ADDED Requirements

### Requirement: Demo provenance
Only with `--demo --json` the report SHALL include a top-level `demo` string identifying the sample data sources.

#### Scenario: Redacted sample
- **WHEN** a user runs `buildbill --demo --json --redact`
- **THEN** the single JSON object identifies the Vercel CLI test fixtures and OpenAPI schema and uses placeholder names
