# Tasks

## 1. Invoice match
- [x] 1.1 Pacific Time window, retention note, daily totals in JSON (fix/pt-window); verify window and json tests, `pnpm ci:all`.
- [ ] 1.2 PR-only preset fix first, fixed-Turbo machine suggestion (fix/fixes-m5); verify test/fixes.test.ts, `pnpm ci:all`.
- [x] 1.3 Project-qualified branch rows, coverage split failed vs missing (fix/coverage-split); verify breakdown and cli tests, `pnpm ci:all`.

## 2. Trust and first run
- [x] 2.1 `--api` only with explicit VERCEL_TOKEN, early scope line and listing progress (fix/api-token-progress); verify canary and cli tests, `pnpm ci:all`.
- [ ] 2.2 `--demo` from bundled fixtures without token or network (feat/demo-flag); verify packed tarball `npx buildbill --demo`, `pnpm ci:all`.
- [ ] 2.3 Refactor check, README demo regenerated, docs match; archive m5; verify `pnpm ci:all`.
