# m4-release

## Why
m0-m3 built a correct, read-only report, but nobody can run it: there is no README, no LICENSE file, nothing on npm,
and no way for a user with a real invoice to tell us whether the totals match. Version 0.x stays "beta" until such a
report arrives (AGENTS.md), so m4 ships the package and the feedback path together.

## What Changes
- README.md: what buildbill answers, `npx buildbill`, how it finds the token (same places as the Vercel CLI), the
  `--json`, `--redact` and `--card` sections, the beta notice, read-only and no-telemetry statement.
- A demo generated from oracle fixtures only (`pnpm demo`): the terminal report in the README and the share card PNG;
  a test fails when the README block differs from the CLI output.
- LICENSE (MIT), package.json metadata (repository, homepage, bugs, keywords), version 0.1.0, CHANGELOG.md.
- Issue forms: "Does buildbill match your invoice?" (window, coverage line, estimated total, invoice amount, a
  reminder to use `--redact`) and a bug report.
- A release workflow: a `v*` tag equal to the package.json version runs the CI checks and publishes to npm with
  provenance through npm trusted publishing (OIDC, no stored token).
- Launch drafts for the owner to post.

## Capabilities

### New Capabilities
- `release`: package contents, README demo, version tag, provenance publish, invoice-match issue form.

### Modified Capabilities
None.

## Impact
- Files: README.md, LICENSE, CHANGELOG.md, package.json, .github/ISSUE_TEMPLATE/, .github/workflows/release.yml,
  tools/demo/, test/readme.test.ts, docs/demo-card.png. No change to src/ behaviour.
- Oracle sources: none new; the demo serves existing fixtures under test/fixtures.

## Owner decisions (public or irreversible)
- Configuring the npm trusted publisher and pushing tag `v0.1.0` (task 2.2) waits for the owner's OK.
- Posting launch drafts.

## Out of scope
Any new report feature, a website, Homebrew or standalone binaries, telemetry, claiming invoice accuracy.
