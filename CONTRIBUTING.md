# Contributing

1. Read [AGENTS.md](AGENTS.md) (rules) and [docs/ORACLE.md](docs/ORACLE.md) (where truth comes from).
2. Work is planned as OpenSpec changes in `openspec/changes/`. Pick a task, keep one task per commit.
3. Before a pull request: `pnpm ci:all` passes. A PR names the change and task it completes.
4. Fixtures: every file under `test/fixtures/` is JSON `{"source": "<manifest entry name>[#anchor]", "body": <response>}`, where
   `source` is the `name` of an entry in `tools/oracle/manifest.json`, optionally followed by `#` and the name of the test
   or section it was ported from, or else a URL; `pnpm contract` fails on any other fixture.
5. [Tell us whether buildbill matches your invoice](https://github.com/marwanvx/buildbill/issues/new?template=invoice-match.yml).

See [Report flags](README.md#report-flags) for JSON output, redaction and share cards.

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

PRs changing only root `*.md` files (except `README.md`) or files under `openspec/`, `.claude/` or `.agents/` report all four
required checks on Linux and skip the work inside them. Changes to `README.md` or files under `docs/` run the PR matrix because tests read those files.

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
pnpm install --frozen-lockfile && pnpm build
npm version 0.0.0-bootstrap.0 --no-git-tag-version
npm pack --dry-run
```

Stop unless the file list includes `dist/index.mjs`. Check the package version in the dry run because the CLI
still reports the version it bundled at build time. With 2FA enabled on the owner's npm account, run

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
