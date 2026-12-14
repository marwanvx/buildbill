# AGENTS.md

buildbill is a TypeScript CLI (`npx buildbill`) that estimates Vercel Build CPU costs per project, branch, author,
bot and coding agent, from the billed CPU time on each deployment. It sends only GET requests and is published to npm.

Read [CONTRIBUTING.md](CONTRIBUTING.md) before changing code. It explains how every number stays traceable to a pinned Vercel source.
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) covers modules and domain types,
[docs/ORACLE.md](docs/ORACLE.md) the pinned upstream sources, and [docs/JSON.md](docs/JSON.md) the output format.

## Commands

| What | Command |
|---|---|
| First run after clone (downloads the pinned Vercel sources the tests read) | `pnpm install && pnpm oracle:fetch` |
| Everything CI runs per change | `pnpm ci:all` |
| One test file | `pnpm vitest run test/<file>.test.ts` |
| Run the CLI offline | `pnpm dev --demo` |
| After changing report output: print the README demo block and regenerate `docs/demo-card.png` | `pnpm demo` |

## Rules that tests enforce

- Every Vercel API field the code reads is declared in `src/vercel/fields.ts` with a pinned source. `pnpm contract`
  fails otherwise. Don't add a field you can't cite from docs/ORACLE.md.
- Fixtures in `test/fixtures/` come from the Vercel CLI's tests or the OpenAPI schema and name their source. Never
  invent a response shape, and never edit a fixture to make a test pass.
- A missing or malformed field is reported as unavailable. Never estimate a value Vercel didn't send.
- Money is integers: CPU in milliseconds, cost in micro-dollars. The price is one constant in `src/model/money.ts`.
- Every breakdown must reconcile with the total.
- The token must never reach any output. `test/canary.test.ts` checks stdout, stderr, JSON, errors and the card.
- The HTTP client sends GET only.
- Don't claim invoice accuracy anywhere: 0.x is beta.

## Code style

- TypeScript strict with `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`, ESM, Node 22 or later.
  Parse API data with zod at the boundary, keeping unknown keys. Use discriminated unions and exhaustive switches.
  No `any` and no `as` casts.
- Test behaviour through public seams (CLI output, JSON report, analysis functions). Every new guard gets a test
  that shows it rejecting bad input.
- Prefer Node built-ins. A new dependency needs a row in the dependency table in docs/ARCHITECTURE.md.
- If user-visible behaviour changes, update README.md, docs/JSON.md and CHANGELOG.md `[Unreleased]` in the same PR.
- Conventional Commits, one logical change per PR.

## Gotchas

- `duration.cpuTimeForBilling` exists only in the Vercel CLI's inspect command: the OpenAPI spec lacks it and
  `@vercel/sdk` strips it. Billing data is therefore fetched with our own client. `test/sdk-proof.test.ts` guards this.
- `pnpm knip` and `pnpm contract` force oxc-parser's WASI build so they run on CPUs without AVX2. If
  `NAPI_RS_FORCE_WASI` is already set, that value wins. CI sets it empty, because the WASI resolver can't read Windows
  drive paths.
- `tools/oracle/cache` holds fetched Vercel CLI test files. `vitest.config.ts` excludes them, and so must any new
  tool config.
- Tests that list 1,000 deployments need an explicit 30 s timeout on slow machines.
- `test/readme.test.ts` compares the README demo block with `pnpm demo` output byte for byte, and requires
  absolute links (npm renders the README outside the repo).
