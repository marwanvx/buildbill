# Design

## Context
The CLI is built by tsdown into dist/ (bin `buildbill`, bundled Inter font, optional @takumi-rs/core and
@napi-rs/keyring). CI already packs the tarball and runs `npx buildbill --version` from it on every OS. Tests run the
CLI in-process against msw serving oracle fixtures (test/harness.ts).

## Decisions
- **Demo from the test harness**: tools/demo/index.ts starts the same msw handlers with the existing fixtures, runs
  `main` with a fixed window and `--card docs/demo-card.png`, and prints the terminal report. README holds the output
  between `<!-- demo:start -->`/`<!-- demo:end -->` markers; test/readme.test.ts regenerates it and compares. No new
  fixture, so no hand-invented data. Alternative: a screenshot: rejected (goes stale silently).
- **Trusted publishing** (`id-token: write`, `npm publish --provenance --access public`) instead of an NPM_TOKEN
  secret: no long-lived secret, provenance attestation for free. The workflow fails before publishing when the tag
  is not `v` + package.json version. Requires npm >= 11.5 on the runner (check current docs before writing it).
- **Version 0.1.0** keeps the beta label; 1.0 only after an invoice match.
- **Issue forms** (YAML) rather than markdown templates, so the invoice report has required fields.

## Risks
- The npm name `buildbill` must still be free at publish time (`npm view buildbill`); else the owner picks a scope.
- The demo window must give a non-trivial report from the existing fixtures; if it does not, the demo task stops and
  reports rather than inventing data.
