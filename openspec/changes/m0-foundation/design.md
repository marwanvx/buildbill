# Design

## Decisions
1. **Toolchain** (versions and capabilities: docs/ARCHITECTURE.md Dependencies). tsdown builds one ESM file with a
   shebang and runs publint and attw itself (`publint: 'ci-only'`, attw `profile: 'esm-only'`), so no separate tools.
   TypeScript 7's native compiler makes `tsc --noEmit` cheap enough for an edit hook.
2. **No CLI framework**: `node:util` parseArgs and styleText cover one command with flags. Revisit only if m3 adds subcommands.
3. **HTTP**: global fetch with AbortSignal.timeout, a GET-only wrapper, retry on 429 honouring Retry-After (oracle: Vercel CLI client).
4. **@vercel/sdk not used for billing fields**: its response validation follows the OpenAPI spec, which lacks them.
   Task 2.4 records proof either way; if it keeps unknown keys, it may be used for listing in m1.
5. **Contract check** is a small TypeScript script using the compiler API to find property reads on parsed Vercel types,
   compared with the registry; cheaper than a lint plugin and runs in `pnpm ci:all`.
6. **Mock API**: msw with `onUnhandledRequest: 'error'`, so a test can never reach the real Vercel.
7. **Package manager**: pnpm (lockfile, `pnpm outdated` gate); users run with npx.

## Risks
- The Vercel CLI moves the billing code: the drift job opens an issue; the pin keeps tests stable meanwhile.
- No live account: mitigated by oracle-only fixtures and the 0.x beta label (AGENTS.md).
