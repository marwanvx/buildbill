# Contributing to buildbill

buildbill reports money, and most people who run it can't check the result against anything else. So the project has
one priority above features: every number must trace back to something Vercel publishes. The rules below exist for
that reason.

## Setup

```sh
git clone https://github.com/marwanvx/buildbill.git && cd buildbill
pnpm install
pnpm oracle:fetch   # downloads the pinned Vercel sources the tests and contract check read
pnpm ci:all         # typecheck, lint, tests (including the contract check), knip and build (CI also smoke-tests the packed tarball)
```

Node.js 22 or later, and pnpm (the version is pinned in `package.json`).

| Task | Command |
|---|---|
| Run from source against the bundled sample | `pnpm dev --demo` |
| Run from source against a local server | `VERCEL_TOKEN=test pnpm dev --api http://127.0.0.1:<port> --since 2026-12-01 --until 2026-12-14` |
| Tests, or one file | `pnpm test`, `pnpm vitest run test/<file>` |
| Check that every field in the API schemas is registered and exists in its pinned source, and that every fixture names its source | `pnpm contract` |
| Compare pinned sources with upstream heads (runs weekly in CI) | `pnpm oracle:drift` |
| Print the README demo report (paste it between the demo markers) and regenerate `docs/demo-card.png` | `pnpm demo` |

## How correctness is kept

buildbill is developed without a live paid Vercel account. Truth comes from pinned upstream sources listed in
[docs/ORACLE.md](docs/ORACLE.md): the Vercel CLI at a fixed commit, Vercel's OpenAPI schema at a fixed commit, and dated
quotes from Vercel's docs and changelog. Each pinned file is verified by its sha256.

- **Every field has a citation.** Each Vercel API field the code reads is declared once in
  [`src/vercel/fields.ts`](src/vercel/fields.ts) with its source. `pnpm contract` fails when code reads a field
  outside the registry or the field is missing from that source.
- **Fixtures aren't invented.** Files in `test/fixtures/` are ported from the Vercel CLI's test mocks or OpenAPI
  examples, or generated from the schema. Each is `{"source": "<manifest entry>[#test or section]", "body": <response>}`,
  or uses a URL as the source. Never edit a fixture to make a test pass.
- **Missing means unavailable.** If a field is absent or has the wrong type, the report counts it as unavailable and
  shows coverage. Don't guess or derive a value Vercel didn't send. This follows the Vercel CLI, which prints "unavailable".
- **Parse at the boundary.** API responses are `unknown` until a zod schema parses them, and unknown keys are kept.
  A change in response shape must degrade the report, never crash it. Property tests feed missing, null, extra and
  wrong-typed fields.
- **Money is integers.** CPU time is whole milliseconds and cost is whole micro-dollars. The price per CPU minute is one
  constant in `src/model/money.ts`, with its source and the date it was checked.
- **Totals reconcile.** Every breakdown sums to the report total. The code checks this at runtime and the tests do too.
- **Read-only and secret-safe.** The HTTP client refuses any method except GET. A canary-token test checks that the
  token never reaches stdout, stderr, JSON, errors or the card.
- **Port, don't guess.** Behaviour the Vercel CLI already has (credential location, team scope, pagination, retries)
  is translated from its source at the pinned commit, along with its tests. The port names its source file.
- **0.x stays beta** until real invoices confirm the totals. Don't claim invoice accuracy in code, docs or output.

To change a pin, use its own commit: re-fetch, review the registry diff, update fixtures and note it in the changelog.

## Code

- TypeScript in strict mode (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), ESM. Prefer discriminated
  unions, branded IDs and exhaustive `switch`es. Avoid `any` and `as` casts.
- Test behaviour at public seams: CLI output, the JSON report and the analysis functions. The test server
  (msw) serves only oracle fixtures and fails on any unhandled request.
- A guard ships with a test that shows it rejecting bad input.
- New runtime dependencies need a strong reason. Prefer Node built-ins. Add a row to the dependency table in
  [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) with the version, why it's needed and what it replaced.
- Comments explain only what the code can't show.
- Use [Conventional Commits](https://www.conventionalcommits.org/). Keep one logical change per pull request and run
  `pnpm ci:all` before you open it. If user-visible behaviour changes, update README.md, docs/JSON.md and the
  "Unreleased" section of CHANGELOG.md in the same PR.

Architecture, module boundaries and domain types are described in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
The JSON format is documented in [docs/JSON.md](docs/JSON.md), and a test checks it against the actual output.

### Troubleshooting

- `pnpm knip` and `pnpm contract` use oxc-parser's WASI build so they also run on CPUs without AVX2. On Windows,
  set `NAPI_RS_FORCE_WASI=` (empty), as CI does: the WASI resolver can't see drive-letter paths.
- The tests under `tools/oracle/cache` are fetched Vercel CLI files. `vitest.config.ts` excludes them.

## CI

Pull requests require four checks: Ubuntu on Node 22, 24 and 26, and Windows on Node 24. Each job verifies the pinned
sources, runs the tests (including the contract check), builds, then installs the packed tarball and smoke-tests it. Ubuntu Node 24 also runs
typecheck, lint and knip. Pushes to `main` and the weekly run add Windows on Node 22 and 26 and macOS
on Node 24. macOS is left off pull requests because hosted macOS runners queue for a long time. Pull requests that only
change Markdown files in the repository root, other than `README.md`, skip the work but still report the required checks.

## Releasing

In a PR, set the version in `package.json` and date the matching release in `CHANGELOG.md` (YYYY-MM-DD).
Merge the PR and check out the merged commit on `main`.

### First release only

The [package must already exist on npm](https://docs.npmjs.com/cli/commands/npm-trust/) before the owner can
configure trusted publishing. If the name is free, reserve `0.1.0` for the workflow and bootstrap from a temporary
clone. Start in the release checkout.

```sh
release=$(git rev-parse HEAD)
tmp=$(mktemp -d)
git clone https://github.com/marwanvx/buildbill.git "$tmp"
cd "$tmp"
git checkout --detach "$release"
pnpm install --frozen-lockfile
npm version 0.0.0-bootstrap.0 --no-git-tag-version
pnpm build
npm pack --dry-run
```

Stop unless the file list includes `dist/index.mjs`. With 2FA enabled on the owner's npm account, run

```sh
npm login
npm publish --access public --tag bootstrap
npm dist-tag ls buildbill
```

[npm documents](https://docs.npmjs.com/cli/v11/commands/npm-dist-tag/#description) that `--tag` overrides the
default `latest` tag, but doesn't specify the first publish case. Check the listing above in case `latest`
points to the bootstrap until the workflow publishes `0.1.0`.

Once the package exists and `release.yml` is on GitHub, open **Settings → Trusted Publisher** for `buildbill`
on npmjs.com and select **GitHub Actions**. Enter `marwanvx` as the owner, `buildbill` as the repository and
`release.yml` as the workflow filename. Leave the environment blank and allow direct `npm publish`. Complete the
first workflow publish within two days or [recreate the trusted publisher](https://docs.npmjs.com/trusted-publishers/).

### Tag the release

Back in the original release checkout, run `git tag v0.1.0 && git push origin v0.1.0` for the first release.
For later releases, substitute the exact version from `package.json`.

The build job checks the tag against `package.json` before installing dependencies, runs the CI checks and
packs the CLI. Only the publish job can request a GitHub OIDC token. It publishes the tarball with provenance
without checking out the repository or using a stored npm token.
