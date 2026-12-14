# Contributing

1. Read [AGENTS.md](AGENTS.md) (rules) and [docs/ORACLE.md](docs/ORACLE.md) (where truth comes from).
2. Work is planned as OpenSpec changes in `openspec/changes/`. Pick a task, keep one task per commit.
3. Before a pull request: `pnpm ci:all` passes. A PR names the change and task it completes.
4. Fixtures: every file under `test/fixtures/` is JSON `{"source": "<manifest entry name>[#anchor]", "body": <response>}`, where
   `source` is the `name` of an entry in `tools/oracle/manifest.json`, optionally followed by `#` and the name of the test
   or section it was ported from, or else a URL; `pnpm contract` fails on any other fixture.
5. Bugs about wrong totals: share the billing window, coverage, estimated total and corresponding invoice amount. Remove identifying details before sharing output.

## Report flags

You can combine all three flags with `pnpm dev --json --redact --card out.png`. Review the output before sharing it.

| Flag | Effect |
|---|---|
| `--json` | Print the full [JSON report](docs/JSON.md) to stdout. Errors go to stderr. |
| `--redact` | Replace team, project, branch and login names with placeholders and remove deployment IDs in terminal and JSON reports. |
| `--card <file>` | Write a 1200×630 PNG without names or deployment IDs, even without `--redact`. The terminal or JSON report still prints. If rendering or writing fails, the CLI reports the cause on stderr and exits 1. |

## CI

PRs require four checks. Branches can merge without being up to date with main.

- `ci (ubuntu-latest, node 22)`
- `ci (ubuntu-latest, node 24)`
- `ci (ubuntu-latest, node 26)`
- `ci (windows-latest, node 24)`

Hosted macOS runners can take 15 minutes to start, and personal accounts have five concurrent macOS
slots. To keep that queue from blocking merges, pushes to main, weekly runs and manual runs test
Ubuntu and Windows on Node 22, 24 and 26 plus macOS on Node 24. Fix macOS failures on main in a follow-up PR.

Each combination verifies the pinned oracle files even on cache hits, runs tests, builds with publint,
and installs and smoke-tests the packed CLI. Ubuntu Node 24 seeds the oracle cache and runs typecheck,
lint, contract and knip once. Keep these steps in sync with `pnpm ci:all`.

PRs changing only root `*.md` files or files under `openspec/`, `.claude/` or `.agents/` report all four
required checks on Linux and skip the work inside them. Changes under `docs/` run the PR matrix because tests read those files.

## Releasing

The [package must already exist on npm](https://docs.npmjs.com/cli/commands/npm-trust/) before the owner can
configure trusted publishing. If the name is free, the owner first publishes a reviewed prerelease such as
`0.0.0-bootstrap.0` from a temporary copy using an interactive npm login and `npm publish --access public --tag bootstrap`.
Keep `0.1.0` for the workflow so it gets provenance.

Once the package exists and `release.yml` is on GitHub, open **Settings → Trusted Publisher** for `buildbill`
on npmjs.com and select **GitHub Actions**. Enter `marwanvx` as the owner, `buildbill` as the repository and
`release.yml` as the workflow filename. Leave the environment blank and allow direct `npm publish`. Complete the
first workflow publish within two days or [recreate the trusted publisher](https://docs.npmjs.com/trusted-publishers/).

1. In a PR, set the version in `package.json` and date the matching release in `CHANGELOG.md` (YYYY-MM-DD).
2. Merge the PR and check out the merged commit on `main`.
3. Replace `X.Y.Z` with that exact version and run `git tag vX.Y.Z && git push origin vX.Y.Z`.

The build job checks the tag against `package.json` before installing dependencies, runs the CI checks and
packs the CLI. Only the publish job can request a GitHub OIDC token. It publishes the tarball with provenance
without checking out the repository or using a stored npm token.
