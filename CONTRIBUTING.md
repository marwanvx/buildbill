# Contributing

1. Read [AGENTS.md](AGENTS.md) (rules) and [docs/ORACLE.md](docs/ORACLE.md) (where truth comes from).
2. Work is planned as OpenSpec changes in `openspec/changes/`. Pick a task, keep one task per commit.
3. Before a pull request: `pnpm ci:all` passes. A PR names the change and task it completes.
4. Fixtures: every file under `test/fixtures/` is JSON `{"source": "<manifest entry name or URL>", "body": <response>}`, where
   `source` is the `name` of an entry in `tools/oracle/manifest.json` or a URL; `pnpm contract` fails on any other fixture.
5. Bugs about wrong totals: attach `buildbill --json --redact` output and what your Vercel invoice says.
