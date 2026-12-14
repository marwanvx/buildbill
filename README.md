# buildbill

buildbill shows which projects, branches, authors, bots and coding agents account for your Vercel team's Build CPU costs.

**Beta.** Estimates use each build's billed CPU time. We haven't checked them against an invoice yet.
[Please report whether your totals match](https://github.com/marwanvx/buildbill/issues/new?template=invoice-match.yml).

## Quick start

Use Node.js 22 or later. Try without a token: `npx buildbill --demo`.

For your own builds, run `vercel login` or set `VERCEL_TOKEN`, then run the CLI.

```sh
npx buildbill
```

To check a specific invoice, use your team slug and billing dates.

```sh
npx buildbill --team acme --since 2026-11-01 --until 2026-11-30
```

```text
Options:
  --demo          Show fixed sample data offline without a token
  --since <date>  First day in Pacific Time, YYYY-MM-DD (default: 29 days before the last day)
  --until <date>  Last day in Pacific Time, inclusive, YYYY-MM-DD (default: now)
  --team <value>  Team id (team_...) or slug (default: the team vercel switch saved, else your default team, else your personal account)
  --api <url>     Custom API URL (requires nonempty VERCEL_TOKEN for that server, never uses your saved Vercel login)
  --json          Print the full report as JSON
  --card <file>   Write a 1200x630 PNG without names or deployment IDs
  --redact        Hide team, project, branch and login names and deployment IDs
  --version       Print the version
  --help          Print this help
```

The earliest date you can pass to `--since` or `--until` is 2000-01-01.
Dates include both endpoints in Pacific Time (America/Los_Angeles), like [Vercel Usage](https://vercel.com/docs/pricing/manage-and-optimize-usage).
By default, buildbill covers the previous 29 calendar days and today through now. It groups deployments by creation
time, shows the peak day by billed CPU and includes every day in [JSON](docs/JSON.md), even days without builds.
For live reports starting more than 30 days ago, the terminal warns about retention. [New Pro teams keep deployments for 30 days by default](https://vercel.com/changelog/new-pro-teams-now-default-to-30-day-deployment-retention),
so older builds may be missing even when every returned build has billing data.

## Token

With `--api`, set a nonempty `VERCEL_TOKEN` for that server. buildbill never uses your saved Vercel login
with `--api`. If the variable is missing or blank, buildbill exits 2 before making any request.

Without `--api`, buildbill uses `VERCEL_TOKEN` first if it is nonempty. Otherwise it looks for the token saved by `vercel login`.
buildbill checks `VERCEL_TOKEN_STORAGE` first, then `credStorage` in the Vercel CLI's `config.json`.
If neither setting is valid, it uses `file`.

| Storage setting | First choice | Fallback |
|---|---|---|
| `file` | Vercel CLI's `auth.json` | OS keyring |
| `keyring` or `auto` | OS keyring | Vercel CLI's `auth.json` |

The search stops at the first nonempty token. If the saved token has expired, run `vercel login` again.
buildbill never accepts a token as a flag.

## Demo

`--demo` reads bundled fixtures without looking up credentials or making network requests.
The sample dates are fixed and never trigger a retention warning.
It works with `--json`, `--redact` and `--card`. `--api`, `--team`, `--since` and `--until` are unavailable.

`pnpm demo` prints the same report and generates the share card below.
Only two of these four builds had billing data. The total covers those two builds.

<!-- demo:start -->
```text
Sample data from the Vercel CLI's test fixtures and Vercel's OpenAPI schema.
buildbill 0.1.0 (beta): team acme, 2020-03-20 to 2020-03-20 (Pacific Time)
4 deployments; 2 had billing data, 2 without billing data.
Total: 20.0 CPU minutes, $0.07 (estimate), 2 of 4 builds had billing data.
Peak day: 2020-03-20, 20.0 CPU minutes

Fixes:
  Deployments > Configuration > Ignored Build Step > Behavior (GitHub/GitLab only): "Only build previews for pull requests" — addresses up to 1 build, 8.0 CPU minutes, $0.03 (PR state unknown)
  Add to vercel.json, or combine with your existing ignoreCommand: {"ignoreCommand":"[ \"$VERCEL_ENV\" != \"production\" ] && { [ \"$VERCEL_GIT_COMMIT_AUTHOR_LOGIN\" = 'cursoragent' ]; }"} — addresses 1 build, 8.0 CPU minutes, $0.03
  Fixes may overlap. buildbill changes nothing.

By branch:
  acme-web/main                    12.0 CPU minutes, $0.04, 1 build
  acme-web/cursor/fix-header-1a2b  8.0 CPU minutes, $0.03, 1 build
  Total                            20.0 CPU minutes, $0.07, 2 builds

By author:
  acme-dev     12.0 CPU minutes, $0.04, 1 build
  cursoragent  8.0 CPU minutes, $0.03, 1 build
  Total        20.0 CPU minutes, $0.07, 2 builds

By actor:
  human         12.0 CPU minutes, $0.04, 1 build
  coding agent  8.0 CPU minutes, $0.03, 1 build
  Total         20.0 CPU minutes, $0.07, 2 builds

By project:
  acme-web  20.0 CPU minutes, $0.07, 2 builds
  Total     20.0 CPU minutes, $0.07, 2 builds

By target:
  production  12.0 CPU minutes, $0.04, 1 build
  preview     8.0 CPU minutes, $0.03, 1 build
  Total       20.0 CPU minutes, $0.07, 2 builds

By machine:
  standard, 4 vCPU  12.0 CPU minutes, $0.04, 1 build
  enhanced, 8 vCPU  8.0 CPU minutes, $0.03, 1 build
  Total             20.0 CPU minutes, $0.07, 2 builds

Waste signals:
  Failed or canceled builds: 0 builds, 0.0 CPU minutes, $0.00
  Superseded preview builds: 0 builds, 0.0 CPU minutes, $0.00 (excludes replacements after --until)

Machine switches:
  acme-web, 2020-03-20: enhanced, 8 vCPU to standard, 4 vCPU

Costs are estimates at $0.0035 per CPU minute, before included usage or credits.
```
<!-- demo:end -->

![share card](https://raw.githubusercontent.com/marwanvx/buildbill/main/docs/demo-card.png)

On GitHub and GitLab, the [PR-only preset](https://vercel.com/changelog/pull-request-only-preset-now-available-for-preview-builds)
keeps production and open-PR previews building. The estimate is an upper bound because buildbill doesn't check PR state.
The login and branch rules are narrower alternatives. Their costs can overlap.

When every billed build in a project ran on fixed Turbo and there was no elastic switch, buildbill suggests trying
enhanced (8 vCPU). The cost shown is what ran on Turbo (30 vCPU). Builds may take longer on enhanced.

## Report flags

When stderr is a terminal, buildbill shows the selected scope, why it was chosen and the billing window
before listing deployments. It updates the count after each page. `--redact` hides the team name and ID
in progress messages. Redirect stderr to suppress progress.

You can combine all three flags with `npx buildbill --json --redact --card out.png`. Review the output before sharing it.

| Flag | Effect |
|---|---|
| `--json` | Print the full [JSON report](https://github.com/marwanvx/buildbill/blob/main/docs/JSON.md) to stdout. Errors go to stderr. |
| `--redact` | Replace team, project, branch and login names with placeholders and remove deployment IDs in terminal and JSON reports. |
| `--card <file>` | Write a 1200×630 PNG without names or deployment IDs, even without `--redact`. The terminal or JSON report still prints. If rendering or writing fails, the CLI reports the cause on stderr and exits 1. |

## What it reads and what it never does

buildbill makes read-only GET requests for account and team details, the deployment list and individual builds.
It reads build status, Git metadata, machine settings and billed CPU time. The branch breakdown groups builds by project and branch, so `web/main` and `docs/main` have separate totals.
Coverage distinguishes deployments **without billing data** (the detail loaded but lacked usable CPU time)
from those that **failed to load** (including requests skipped after rate limiting). Only builds with billing data contribute to costs.

buildbill never changes your Vercel settings, applies suggested fixes or prints your token. It sends no telemetry.
Use `--api` only with a server you trust. It receives the value of `VERCEL_TOKEN`.

## Pricing source

[The price constant](https://github.com/marwanvx/buildbill/blob/main/src/model/money.ts) uses
[Vercel's starting rate for paid teams](https://vercel.com/docs/pricing) of $0.0035 per CPU minute,
checked on 2026-12-14. Estimates show costs before included usage or credits.

## Licence

[MIT](https://github.com/marwanvx/buildbill/blob/main/LICENSE)
