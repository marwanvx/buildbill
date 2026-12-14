# buildbill: guide for contributors and coding agents

buildbill is a read-only command-line tool (`npx buildbill`) that shows Vercel teams where their Build CPU bill went:
which branches, authors, bots and coding agents triggered billed builds, when Vercel moved a project to a bigger
(elastic) build machine, and the one-line config change that stops the waste. TypeScript, Node.js, published on npm.

Read first: [CONTRIBUTING.md](CONTRIBUTING.md), [docs/ORACLE.md](docs/ORACLE.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
Plan and requirements: `openspec/` (`openspec list`, `openspec show <change>`).

## Commands (created by the m0-foundation change; keep this table true)
| What | Command |
|---|---|
| Everything CI checks per change (typecheck, Biome lint+format, tests, contract check, package checks) | `pnpm ci:all` |
| Tests only / one file | `pnpm test` / `pnpm vitest run <file>` |
| Contract check: every Vercel field the code reads is in the field registry and in a pinned oracle source, every fixture names its source (needs the oracle cache) | `pnpm contract` |
| Fetch pinned oracle sources (verifies sha256) | `pnpm oracle:fetch` |
| Re-fetch the upstream heads and check the registry against them (exit 10 = a field is missing at head; the weekly workflow runs it) | `pnpm oracle:drift` |
| Run the CLI from source (local mock server, `--api` requires a nonblank `VERCEL_TOKEN` for that server) | `VERCEL_TOKEN=mock-token pnpm dev --api http://127.0.0.1:<port> --since 2026-12-01 --until 2026-12-14 --team <slug or team_id>` |
| Print the terminal report for the README demo block and regenerate `docs/demo-card.png` from oracle fixtures | `pnpm demo` |
| OpenSpec | `openspec list`, `openspec validate --all` |

## Rules (the owner has no Vercel Pro account: correctness comes from these, not from a live run)
- **No field without a citation.** Every Vercel API field the code reads is declared once in the field registry
  (src/vercel/fields.ts) with its pinned source: the Vercel OpenAPI snapshot path, or the pinned Vercel CLI file
  (docs/ORACLE.md). `pnpm contract` fails on any field read outside the registry or missing from its source.
- **Fixtures come only from the oracle**: ported from the Vercel CLI's own test mocks, OpenAPI examples, or generated
  from the OpenAPI schema. Every fixture file names its source. Hand-invented response shapes are forbidden.
- **Missing means unavailable, never inferred** (the Vercel CLI's own rule: it prints "unavailable"). Reports state
  coverage ("1,204 of 1,230 builds had billing data").
- **Validate at the boundary** (zod, unknown keys kept): API data is `unknown` until parsed. Drift in shape must
  never crash the tool; property tests feed missing, null, extra and wrong-typed fields.
- **Money is integers**: CPU milliseconds and micro-dollars, never float dollars. The price per CPU minute lives in one
  constant with its source URL and date. Golden numbers come from the oracle (CLI tests: 1m x 12 vCPU = 12 CPU minutes).
- **Totals reconcile**: every grouping sums to the same total; the report prints the total next to every breakdown.
- **Read-only and secret-safe**: the HTTP client refuses any method but GET; the token never reaches logs, errors,
  JSON output or the share card (a canary-token test checks all outputs). No telemetry.
- **Port, don't guess**: behaviour that exists in the Vercel CLI (auth file location, team scope, pagination,
  deployment listing) is translated from its source at the pinned commit, with its tests ported.
- **Version 0.x is "beta"** until a real account confirms the totals match an invoice (issue template
  "Does buildbill match your invoice?"). Never claim invoice accuracy before that.
- Every guard gets a failure proof: a test or log that shows it failing on bad input.
- One home per fact: oracle pins in docs/ORACLE.md, dependencies and domain types in docs/ARCHITECTURE.md.

## Code rules
- TypeScript strict (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), ESM, Node >= 22.
- Before editing .ts files read .claude/skills/typescript-best-practices/SKILL.md (discriminated unions, branded
  ids, `unknown` over `any`, no `as` casts, schemas before guards, exhaustive switches).
- Tests: Vitest, behaviour at public seams (CLI output, JSON report, analysis functions), not internals.
  The mock Vercel API serves only oracle fixtures. Snapshot tests for terminal and JSON output.
- No new dependency without a row in docs/ARCHITECTURE.md "Dependencies" (version, why, alternative, maintenance).
- Comments: only the why the code cannot show, one line. A port names its Vercel CLI source once.
- Conventional Commits, one task per commit, no AI attribution.

## Rules learned (one line each; rewrite, don't append history)
- `duration.cpuTimeForBilling` is defined only by the Vercel CLI inspect command: the pinned OpenAPI spec lacks it, and
  @vercel/sdk 1.28.75 getDeployment strips it, so read billing data with our own fetch + zod schemas
  (test/sdk-proof.test.ts fails if a release changes this).
- knip's oxc-parser native binary needs AVX2 (SIGILL, exit 132 on the owner's i7-2600), so `pnpm knip` and
  `pnpm contract` force its WASI build: devDependency `@oxc-parser/binding-wasm32-wasi` (same version as the installed
  oxc-parser), `supportedArchitectures` wasm32 and `shellEmulator` in pnpm-workspace.yaml. An already-set
  `NAPI_RS_FORCE_WASI` wins (CI sets it empty): oxc-resolver's WASI build cannot see Windows drive paths.
- vitest needs `vitest.config.ts` excluding `tools/oracle/cache`, which holds the fetched Vercel CLI tests (they fail to import).
- tsdown `attw` fails a bin-only package with "Package has no types", so it stays off; Biome 2 also formats .md, so
  biome.json excludes `**/*.md`.
- TypeScript 7 ships no `tsserver.js`. The typescript-lsp plugin's `typescript-language-server` falls back to TypeScript 6 installed next to it (bun global).
- Vitest's `.vitest/` cache must stay ignored by Biome and Git so repeated CI runs stay clean.
- The CLI 1,000-deployment tests need an explicit 30 s timeout under taskset load.
- Solo repo: keep the PR merge path to checks that catch real bugs here (Linux + Windows); macOS runs on main/weekly because hosted macOS queues block merges and personal accounts get 5 macOS slots.
