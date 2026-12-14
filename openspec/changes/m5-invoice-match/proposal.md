# m5-invoice-match

## Why
User research (.claude/skills/buildbill/archive/users-2026-12) shows people run buildbill after a spend alert or an
invoice and expect its numbers to line up with Vercel's Usage page and invoice. Today they cannot: buildbill counts UTC
days while Vercel Usage uses full days in Pacific Time, older deployments may be gone (30-day retention for new Pro
teams), "unavailable" mixes failed reads with missing data, and the cheapest agent/bot fix (Vercel's "pull requests
only" Ignored Build Step preset, 2026-11-17) is not suggested. Trust and first-run gaps block first use.

## What Changes
- Window days in Pacific Time (America/Los_Angeles), as Vercel Usage custom dates; a retention note when the window
  starts more than 30 days ago; daily totals in JSON.
- Fixes: the "pull requests only" preset first for bot/agent previews; a fixed Turbo (30 vCPU) project gets a
  machine suggestion.
- Branch rows are project-qualified; coverage splits "failed to load" from "no billing data".
- `--api` uses only an explicit `VERCEL_TOKEN`, never a saved login; scope and listing progress print early.
- `--demo`: the report from bundled oracle fixtures, no token, no network.

## Capabilities
Modified: deployment-listing, terminal-report, json-report, fix-suggestions, cost-breakdown, build-cost, redaction, safe-access, cli-skeleton.

## Impact
src/model/window.ts, src/analysis, src/report, src/cli, src/vercel/auth.ts; docs/JSON.md (schemaVersion stays 1,
adds coverage.failed and changes branch keys and coverage.unavailable semantics), README. Oracle: Vercel docs "Manage and optimize usage" (Pacific Time), changelog 2026-11-17 PR-only
preset, changelog new Pro teams 30-day retention; rows in docs/ORACLE.md.

## Out of scope
Fetching invoices or the billing API, PR state lookups, writing any setting.
