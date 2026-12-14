# oracle-contract Specification

## Purpose

Keeps every Vercel fact buildbill relies on traceable to a pinned oracle source: pinned files, the field registry and sourced fixtures.

## Requirements

### Requirement: Pinned oracle sources
The repository SHALL pin every oracle source with URL, commit or date, and sha256, and `pnpm oracle:fetch` SHALL fail when a downloaded file's hash differs.

#### Scenario: Tampered or changed source
- **WHEN** a cached oracle file's content differs from its manifest sha256
- **THEN** `pnpm oracle:fetch` exits non-zero and names the file

### Requirement: Field registry contract
Code SHALL read Vercel response fields only through the field registry, and every registry entry SHALL exist in its cited pinned source.

#### Scenario: Unregistered field read
- **WHEN** source code reads a Vercel response field that is not in the registry
- **THEN** `pnpm contract` exits non-zero naming the file, line and field

#### Scenario: Registry entry missing from its source
- **WHEN** a registry entry cites a source that does not contain the field
- **THEN** `pnpm contract` exits non-zero naming the entry and source

### Requirement: Fixtures from the oracle only
Every test fixture of a Vercel response SHALL name its oracle source, and the mock API SHALL serve only such fixtures.

#### Scenario: Unsourced fixture
- **WHEN** a fixture file has no source header
- **THEN** `pnpm contract` exits non-zero naming the fixture
