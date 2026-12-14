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

PRs require five checks. Ubuntu runs Node 22, 24 and 26. macOS and Windows each run Node 24.
Pushes to main run all nine OS × Node combinations. Fix a failure specific to a main-only combination
in a follow-up PR.

Each combination verifies the pinned oracle files even on cache hits, runs tests, builds with publint,
and installs and smoke-tests the packed CLI. Ubuntu Node 24 seeds the oracle cache and runs typecheck,
lint, contract, knip and outdated once. Keep these steps in sync with `pnpm ci:all`.

PRs changing only root `*.md` files or files under `openspec/`, `.claude/` or `.agents/` report all five
required checks on Linux and skip the work inside them. Changes under `docs/` run the PR matrix because tests read those files.
