# m0-foundation

## Why
Every later milestone needs three things that must exist before any feature: a pinned oracle (the owner has no
Vercel Pro account, so the Vercel CLI source and the OpenAPI snapshot are the only truth), a contract check that
stops code from reading fields the oracle does not define, and a read-only, secret-safe HTTP layer.

## What changes
- Project tooling with current versions only (docs/ARCHITECTURE.md Dependencies): TypeScript 7, tsdown, Vitest,
  Biome, zod, fast-check, msw, knip; `pnpm ci:all` and a GitHub Actions workflow (Linux, macOS, Windows; Node 22, 24, 26).
- `tools/oracle`: manifest with URL, commit and sha256 per source; `pnpm oracle:fetch` verifies hashes.
- Field registry (src/vercel/fields.ts) and `pnpm contract`.
- Fixtures ported from the pinned Vercel CLI inspect tests; a mock Vercel API (msw) that serves only fixtures.
- Auth discovery ported from the Vercel CLI (VERCEL_TOKEN, then the CLI's auth file per OS); a GET-only client.
- CLI skeleton: `buildbill --version`, `--help`, and a clear error when no token is found.
- Freshness gates: `pnpm outdated` fails CI when a dependency is behind latest; Dependabot weekly; a weekly oracle drift job.

## Out of scope
Listing deployments and any cost math (m1, m2), reports and the share card (m3), publishing (m4).

## Oracle sources
docs/ORACLE.md rows 1-4.
