# Tasks

## 1. Package and README
- [x] 1.1 LICENSE (MIT, copyright marwanvx), package.json `repository`, `homepage`, `bugs`, `keywords`, version 0.1.0, CHANGELOG.md with 0.1.0; tarball holds only dist, README.md, LICENSE, package.json; verify the "Pack list" scenario (`pnpm pack --dry-run` in a test or CI step) and `pnpm ci:all`.
- [x] 1.2 `pnpm demo` (tools/demo) renders the terminal report and docs/demo-card.png from existing oracle fixtures only; verify `pnpm demo` output is non-trivial (fixes, breakdowns) and the PNG opens at 1200x630.
- [ ] 1.3 README.md: what it answers, `npx buildbill`, token sources, the demo block between markers, `--json`/`--redact`/`--card` sections (moved from CONTRIBUTING, which links to README), beta notice with the invoice issue link, read-only and no telemetry; test/readme.test.ts compares the demo block to `pnpm demo`; verify the "README demo matches the CLI" scenario.
- [ ] 1.4 Issue forms: .github/ISSUE_TEMPLATE/invoice-match.yml (required window, coverage line, estimated total, invoice amount; `--redact` reminder), bug.yml, config.yml; CONTRIBUTING item 5 links the form; verify the "Invoice-match form" scenario.
- [ ] 1.5 Refactor check (duplicated helpers, knip clean, docs/ARCHITECTURE.md tools list); verify `pnpm ci:all`.

## 2. Release
- [x] 2.1 .github/workflows/release.yml: on tag `v*`, guard the version before install, run shared CI checks and upload the tarball in a read-only build job, then run `npm publish --provenance --access public` via trusted publishing in a separate checkout-free job (pinned action SHAs like ci.yml); Releasing section in CONTRIBUTING; verify the guard fails on a mismatched tag (`act` or a dry-run step on a test tag in a fork-free way: run the guard script locally with a wrong tag).
- [ ] 2.2 Owner gate: owner confirms the npm name, publishes a bootstrap prerelease if the package does not exist, configures the trusted publisher on npmjs.com, pushes `v0.1.0`; verify `npm view buildbill version` is 0.1.0 with provenance and `npx buildbill@0.1.0 --version` prints 0.1.0.
- [ ] 2.3 Launch drafts (.claude/skills/buildbill/launch.md: Show HN, X, Vercel community) for the owner to post; update roadmap.md; archive m4-release; verify docs match the code.
