# Tasks

## 1. Tooling
- [x] 1.1 Scaffold with `npx create-tsdown@latest -t minimal` (read the generated files, keep only what we use), pnpm, TypeScript 7 strict flags from AGENTS.md, Node >= 22; verify `pnpm build && node dist/index.mjs --version`.
- [x] 1.2 Add Vitest, Biome, knip with configs; `pnpm ci:all` = tsc --noEmit, biome ci, vitest run, knip, (pnpm contract: added by 2.2), tsdown build with publint at error level (attw off: bin-only, "Package has no types"), `pnpm outdated`; verify it passes and that each step fails on a planted error (log the failures in the PR).
- [x] 1.3 GitHub Actions ci.yml: matrix ubuntu/macos/windows x Node 22/24/26, pinned action SHAs, pnpm cache; Dependabot weekly for npm and actions; verify a green run link.
- [x] 1.4 Fill docs/ARCHITECTURE.md Dependencies rows from the installed lockfile; verify each version equals npm latest.
- [x] 1.5 Refactor check; verify `pnpm ci:all`.

## 2. Oracle and contract
- [x] 2.1 tools/oracle/manifest.json with the docs/ORACLE.md sources (vercel/vercel commit, file paths for inspect, auth file location, team scope, list pagination; OpenAPI snapshot sha256); `pnpm oracle:fetch`; verify a changed byte fails.
- [x] 2.2 src/vercel/fields.ts registry for the m0 fields and `pnpm contract`; verify the three oracle-contract scenarios.
- [x] 2.3 Port the inspect test fixtures (durations, buildMachine, unavailable cases) into test/fixtures with source headers; golden test: 60,000 ms x 12 cores = 720,000 CPU ms; verify with vitest.
- [ ] 2.4 Prove whether @vercel/sdk keeps `duration.cpuTimeForBilling` when parsing a fixture; record the result in AGENTS.md "Rules learned"; verify the test.
- [ ] 2.5 Refactor check; verify `pnpm ci:all`.

## 3. Safe access and CLI skeleton
- [x] 3.1 Auth discovery ported from the Vercel CLI (env, auth file per OS); verify the token-discovery scenarios on all three OS in CI.
- [ ] 3.2 GET-only client with timeout and 429 retry; zod boundary schemas with unknown keys kept; verify read-only and shape-drift scenarios (fast-check).
- [ ] 3.3 CLI skeleton (--version, --help, no-token exit 2); canary-token test over all outputs; verify cli-skeleton and secret scenarios.
- [ ] 3.4 Packed-tarball smoke job (`pnpm pack`, install in a temp dir, `npx buildbill --version`) in the CI matrix; verify the run link.
- [ ] 3.5 Weekly oracle drift workflow (re-fetch heads, diff the registry, open an issue on change); verify one manual dispatch.
- [ ] 3.6 Refactor check; update docs that changed; verify `pnpm ci:all`.
