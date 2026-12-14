# buildbill

[![CI](https://img.shields.io/github/actions/workflow/status/marwanvx/buildbill/ci.yml?branch=main&label=CI)](https://github.com/marwanvx/buildbill/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/buildbill)](https://www.npmjs.com/package/buildbill)
[![MIT](https://img.shields.io/badge/license-MIT-blue)](https://github.com/marwanvx/buildbill/blob/main/LICENSE)

[![Support me on Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/W4Y52BT776)

**See which branches, people, bots and coding agents spent your team's Vercel build minutes.**

Vercel bills builds in CPU minutes: billable build time multiplied by the vCPUs of the build machine. The Usage page
gives you one total. buildbill estimates where it went from the billed CPU time recorded on each deployment. It shows
which projects, branches and commit authors triggered billed builds. It shows how much came from bots and coding agents such as Cursor, Copilot, Codex, Claude, Devin and v0.
It also flags when a project changed build machines and suggests the Vercel setting that would skip builds you don't need.

```sh
npx buildbill --demo   # sample report: no token, no network
npx buildbill          # your team, the last 30 days
```

Node.js 22 or later. buildbill only sends GET requests, never changes your settings and has no telemetry.

> [!IMPORTANT]
> **Beta.** Numbers are estimates from the billed CPU time Vercel records on each deployment. They haven't been
> checked against a real invoice yet. If you compare a month, please
> [report whether the totals match](https://github.com/marwanvx/buildbill/issues/new?template=invoice-match.yml), even if they don't.
> Right now that report helps the project more than any other contribution.

## What the report shows

This is `npx buildbill --demo`, built from fixtures taken from the Vercel CLI's own tests and Vercel's OpenAPI schema:

<!-- demo:start -->
```text
Sample data from the Vercel CLI's test fixtures and Vercel's OpenAPI schema.
buildbill 0.1.0 (beta): team acme, 2020-03-20 to 2020-03-20 (Pacific Time)
4 deployments; 2 had billing data, 2 without billing data.
Total: 20.0 CPU minutes, $0.07 (estimate), 2 of 4 builds had billing data.
Peak day: 2020-03-20, 20.0 CPU minutes

Fixes:
  Add to vercel.json, or combine with your existing ignoreCommand: {"ignoreCommand":"[ \"$VERCEL_ENV\" = \"preview\" ] && { [ \"$VERCEL_GIT_COMMIT_AUTHOR_LOGIN\" = 'cursoragent' ]; }"} — addresses 1 build, 8.0 CPU minutes, $0.03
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

![Share card generated with --card](https://raw.githubusercontent.com/marwanvx/buildbill/main/docs/demo-card.png)

- **Coverage first.** Each report says how many deployments had billing data. Deployments without it count as
  *without billing data* or *failed to load*. buildbill never fills in a number Vercel didn't report.
- **Breakdowns reconcile.** Every grouping (branch, author, actor, project, target, machine) adds up to the same
  total, down to the millisecond. Branches are qualified by project, so `web/main` and `docs/main` stay separate.
- **Actors.** A build counts as *coding agent* when its commit login belongs to a
  [known agent](https://github.com/marwanvx/buildbill/blob/main/src/analysis/actor.ts) or Vercel marks it as created by Cursor or v0. It counts as
  *bot* for Git bot accounts, other `[bot]` logins and app, integration or system creators. It counts as *human* for
  other Git authors and user creators. Everything else is *unknown*. The author breakdown uses the commit login, or
  the deployment creator when there is no commit login.
- **Waste signals.** Billed builds that failed or were canceled. Billed non-production builds where another deployment
  on the same project and branch was created before they finished.
- **Machine switches.** The first build after a project's machine type or vCPU count changed, and whether
  Vercel's elastic selection made the change.

## Fixes it suggests

buildbill doesn't apply any fix. Each suggestion shows how many builds it matches in the window and what they cost.
These are past costs, not a forecast of savings. Suggestions can overlap, so don't add them together.

| Suggestion | When | What it does |
|---|---|---|
| **Only build previews for pull requests** | GitHub or GitLab previews by bots or agents, or on branches that never deployed to production | Dashboard preset under *Deployments > Configuration > Ignored Build Step*. Production and open-PR previews still build. buildbill can't see PR state, so the figure is an upper bound. |
| `ignoreCommand` | Preview builds by bot or agent logins that never appear on human builds | A `vercel.json` rule that skips preview builds from those commit authors. |
| `git.deploymentEnabled` | The most expensive remaining non-production branches (up to 5 per project, 3 projects) | Turns off automatic deployments for those branches. It is withheld when production ran on the branch, or when any list entry couldn't be read. |
| Build machine | A project that elastic selection moved to a larger machine, or that ran entirely on fixed Turbo (30 vCPU) | Pin the machine used before the first increase, or try enhanced (8 vCPU). Builds may take longer. |

The `ignoreCommand` login rule and the `deploymentEnabled` branch rule skip matching builds even when a PR is open.
Prefer the pull-request preset where it fits.

## Checking an invoice

```sh
npx buildbill --team acme --since 2026-11-01 --until 2026-11-30
```

- Dates are whole days in Pacific Time (America/Los_Angeles), both ends included, the same as
  [custom ranges in Vercel Usage](https://vercel.com/docs/pricing/manage-and-optimize-usage). Deployments are
  assigned to days by creation time.
- Costs use the [list rate for paid teams](https://vercel.com/docs/pricing), $0.0035 per CPU minute (checked
  2026-12-14). They don't subtract included usage, credits or negotiated rates.
- [New Pro teams keep deployments for 30 days](https://vercel.com/changelog/new-pro-teams-now-default-to-30-day-deployment-retention).
  Builds older than that may be missing from the deployment list, and buildbill warns when a window reaches back that far.
- Use `--json` for per-day totals and every row. The format is documented in
  [docs/JSON.md](https://github.com/marwanvx/buildbill/blob/main/docs/JSON.md).

## Options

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

Dates can't be earlier than 2000-01-01. `--demo` can't be combined with `--api`, `--team`, `--since` or `--until`.
When stderr is a terminal, live scans print the scope, the window and progress there. Redirect stderr to hide them.

## Authentication

buildbill reads the same token as the Vercel CLI and never accepts one as a flag.

1. A nonempty `VERCEL_TOKEN`.
2. Otherwise, the token saved by `vercel login`. Storage follows `VERCEL_TOKEN_STORAGE`, then `credStorage` in the
   Vercel CLI's `config.json`, and defaults to `file`.

| Storage | Tried first | Then |
|---|---|---|
| `file` | the Vercel CLI's `auth.json` | OS keyring |
| `keyring`, `auto` | OS keyring | `auth.json` |

With `--api`, buildbill uses only `VERCEL_TOKEN` and sends it to that server, never your saved login. Use it only
with a server you trust. buildbill also sends the team saved by `vercel switch` unless you pass `--team`.

## Sharing results

| Flag | Output |
|---|---|
| `--json` | The full report on stdout. Errors go to stderr. |
| `--redact` | Replaces team, project, branch and login names with placeholders such as `project-1`. Numbers are assigned per report, so they differ between runs. Removes deployment IDs. Counts and costs stay unchanged. Replace the placeholders before using a fix snippet. |
| `--card <file>` | A 1200×630 PNG with totals and no names or deployment IDs, even without `--redact`. The report still prints. |

The flags combine, for example `npx buildbill --json --redact --card out.png`. Read the output before you post it.

## Limitations

- Only Build CPU is covered. Functions, bandwidth and other usage aren't.
- Teams with many deployments take longer: buildbill requests the details for each deployment, four at a time,
  and honours Vercel's rate limits.
- Exit code 0 can still mean partial coverage. After three rate-limited (HTTP 429) responses in a row, buildbill stops
  requesting details and counts the rest as failed to load. Check the coverage line, or `coverage` in JSON, before
  you rely on a total. Exit code 1 means the run failed and 2 means invalid arguments or no usable token.
- A deployment without `duration.cpuTimeForBilling` is never estimated. That field is what `vercel inspect` shows,
  and older builds may lack it.

## Contributing

Bug reports, invoice comparisons and pull requests are welcome. See [CONTRIBUTING.md](https://github.com/marwanvx/buildbill/blob/main/CONTRIBUTING.md)
to learn how buildbill stays accurate without a live Vercel account, and [SECURITY.md](https://github.com/marwanvx/buildbill/blob/main/SECURITY.md)
for reporting vulnerabilities.

## Support

If buildbill saves you money, [star the repository](https://github.com/marwanvx/buildbill) or buy me a coffee:

[![Support me on Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/W4Y52BT776)

## License

[MIT](https://github.com/marwanvx/buildbill/blob/main/LICENSE)
