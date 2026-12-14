Post only after npm publish of 0.1.0; owner posts.

## Show HN

### Title

Show HN: buildbill – Trace Vercel Build CPU costs to branches and authors

### First comment

Hi HN, I built buildbill to answer a question about Vercel builds. How much billed CPU time went to bots and coding agents across all builds?

Try npx buildbill --demo without a token. For your own builds, run npx buildbill after vercel login. It breaks down estimated costs by project, branch and author, flags build machine switches and suggests one-line fixes. On GitHub and GitLab, one suggestion is “Only build previews for pull requests”. It's read-only and sends no telemetry.

In the README demo, a coding agent accounts for 8 of 20 CPU minutes. The important detail is the coverage line. Only 2 of 4 builds had billing data, so only those 2 count toward the estimate. The demo uses test fixtures.

Use --json for the full report, --redact to hide names and deployment IDs, or --card out.png for a shareable PNG.

I don't have a Vercel Pro account, so I haven't checked the estimates against an invoice. I need a confirmed match on a real invoice to move from beta to 1.0. If you can compare the same billing window, please report either result here.

https://github.com/marwanvx/buildbill/issues/new?template=invoice-match.yml

## X / Twitter

### Standalone post

npx buildbill estimates Vercel Build CPU costs by branch. Read-only beta.

I don't have Vercel Pro, so I haven't checked an invoice yet. I need a match for 1.0. Please report your result.
https://github.com/marwanvx/buildbill/issues/new?template=invoice-match.yml

### Optional thread, post 1 of 2

How much billed CPU time went to bots and coding agents overall? Run npx buildbill for a read-only breakdown of estimated Vercel Build CPU costs by branch and author, plus machine switches and suggested one-line fixes.

Try npx buildbill --json --redact --card out.png

### Post 2 of 2

I don't have a Vercel Pro account, so I haven't checked the estimate against an invoice. Moving from beta to 1.0 takes a confirmed invoice match. Please report matches or differences.

https://github.com/marwanvx/buildbill/issues/new?template=invoice-match.yml

## Vercel Community

### Title

Does buildbill's Build CPU estimate match your Vercel invoice?

### Post

I wrote buildbill, a read-only CLI that estimates Build CPU costs from billed CPU time. I don't have a Vercel Pro account, so I haven't checked it against an invoice yet. I'm looking for reports from teams that can compare the two. A confirmed match on a real invoice is what I need to move from beta to 1.0.

Try `npx buildbill --demo` without a token. If you have an invoice handy, here's how to compare.

1. With Node.js 22 or later, run `vercel login` or set `VERCEL_TOKEN`.
2. Run `npx buildbill --team acme --since 2026-11-01 --until 2026-11-30 --redact` with your team slug and billing dates. Both dates are inclusive, in Pacific Time (America/Los_Angeles).
3. Check how many builds had billing data. The estimate covers only those builds and comes before included usage or credits.
4. [File an invoice report](https://github.com/marwanvx/buildbill/issues/new?template=invoice-match.yml) with the dates, coverage line, estimate and invoice amount. Differences are useful too.

The report breaks down costs by branch and author, including bots and coding agents. It also shows machine switches and suggests one-line fixes. It never applies them.

Use `--json` for the full report or `--card out.png` for a PNG without names or deployment IDs. Keep `--redact` on for terminal or JSON output and review it before sharing.
