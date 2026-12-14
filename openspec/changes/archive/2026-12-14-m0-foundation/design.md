# Design

## Decisions
1. **Toolchain** (versions and capabilities: docs/ARCHITECTURE.md Dependencies). tsdown builds one ESM file with a
   shebang and runs publint itself (`publint: { level: 'error' }`); attw is off because a bin-only package fails it
   with "Package has no types".
   TypeScript 7's native compiler makes `tsc --noEmit` cheap enough for an edit hook.
2. **No CLI framework**: `node:util` parseArgs and styleText cover one command with flags. Revisit only if m3 adds subcommands.
3. **HTTP**: global fetch with AbortSignal.timeout, a GET-only wrapper, retry on 429 honouring Retry-After (oracle: Vercel CLI client).
4. **@vercel/sdk not used for billing fields**: its response validation follows the OpenAPI spec and strips unknown keys,
   so `duration.cpuTimeForBilling` never reaches the caller (proved on SDK 1.28.75 by test/sdk-proof.test.ts). m1 decides
   whether it is still worth using for listing.
5. **Contract check** (`pnpm contract`, tools/contract/) runs in `pnpm ci:all` and checks three things. TypeScript 7 has no
   JS compiler API, so field reads enter only through zod boundary schemas in src/vercel/, parsed with oxc-parser
   (WASI build, see AGENTS.md): every key of a `z.object`-style call must be in the registry (src/vercel/fields.ts),
   and the exported parsed type drops the index signature, so `tsc` rejects reads of unregistered fields elsewhere.
   Each registry entry must exist in its cached source (OpenAPI: resolved through `$ref`/`allOf`/`oneOf`/`anyOf` to the
   property of a GET response schema; Vercel CLI file: a textual property-access check). Each test fixture names its source.
6. **Mock API**: msw with `onUnhandledFrame: 'error'` (msw 3's name for `onUnhandledRequest`), so a test can never reach the real Vercel.
7. **Package manager**: pnpm (lockfile, `pnpm outdated` gate); users run with npx.

## Risks
- The Vercel CLI moves the billing code: the drift job opens an issue; the pin keeps tests stable meanwhile.
- No live account: mitigated by oracle-only fixtures and the 0.x beta label (AGENTS.md).
