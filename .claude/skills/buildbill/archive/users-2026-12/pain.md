## Findings

**The unanswered question is which pushes made a project expensive.** Vercel already ranks projects and explains individual builds. I found no documented team Usage grouping that totals billed CPU by branch, author or agent, or links a machine change to the previews it affected. This is a documentation finding, without live Pro access. All links checked 2026-12-14. Dates below identify announcements or reported events. Customer figures are self-reports.

### What gets charged

- Per deployment, add build and post-build time (including cache upload), round **up once** to whole minutes, then multiply by allocated vCPUs. At Pro list price, 90 seconds on Enhanced costs 16 CPU minutes or $0.056, more than three minutes on Standard at $0.042. [Calculation and example](https://vercel.com/kb/guide/how-reduce-build-costs) · [Pricing](https://vercel.com/docs/pricing)
- [Published rates](https://vercel.com/pricing) per rounded build minute are Basic (2 cores) $0.007, Standard (4) $0.014, Enhanced (8) $0.028 and Turbo (30) $0.105. Hobby includes Basic. Enterprise rates are contractual. [Elastic](https://vercel.com/docs/builds/managing-builds), the default for new paid teams, selects per project using duration and memory. At $0.0035/CPU minute it can choose 4, 8, 30 or, [since Dec 4](https://vercel.com/changelog/elastic-build-machines-can-now-select-a-14-vcpu-machine), 14 cores ($0.049/minute).
- **Turning off concurrency no longer makes Standard free on Pro.** The included Standard slot ended for [new Pro and Enterprise teams Nov 17](https://vercel.com/changelog/standard-build-billing-new-teams) and [existing Pro teams Nov 25](https://vercel.com/changelog/standard-builds-for-existing-pro-teams-have-moved-to-usage-based-billing). [On-demand concurrency](https://vercel.com/docs/builds/managing-builds) defaults to running all pushes immediately, up to 500 concurrent Pro deployments. Pro pays for CPU used. Disabling restores configured limits. [One build per branch](https://vercel.com/docs/builds/build-queues) keeps the active build and only the newest queued push per branch.
- [Pro’s $20 monthly fee](https://vercel.com/docs/plans/pro-plan) includes one deploying seat and $20 expiring credit shared across infrastructure. [Billing](https://vercel.com/docs/plans/pro-plan/billing) starts at account creation or trial end. Invoices cover seats and add-ons ahead and extra usage for the preceding 30 days, with possible mid-cycle threshold invoices. [Invoice details](https://vercel.com/docs/pricing/understanding-my-invoice) show period, amount due, credits and categorized charges. The [Apr 27 rollout](https://vercel.com/changelog/reduced-pricing-for-turbo-build-machines) introduced the Build CPU Minutes line and cut Turbo from $0.126/minute.

### What a team can already investigate

[Team Usage](https://vercel.com/docs/pricing/manage-and-optimize-usage) groups by product or project, with daily, weekly or monthly charts, cycle presets and full **Pacific Time** custom days. Filters affect rows and charts, leaving credit and spend cards unchanged. Team CSV gives time/product/project detail. [Billing API](https://vercel.com/changelog/access-billing-usage-cost-data-api) offers daily FOCUS records (Feb 19). [Deployments](https://vercel.com/docs/deployments/managing-deployments) filters by branch, environment, date and status. [Builds](https://vercel.com/kb/guide/how-reduce-build-costs) compares errors with completions and Diagnostics shows phase timings. [Since Sep 21](https://vercel.com/changelog/deployments-now-show-billable-duration-and-cpu-minutes), deployment details and inspect show billable duration and CPU minutes.

### Where teams got surprised

- [Emergomes2, Oct 2–12](https://community.vercel.com/t/elastic-build-machines-feedback-thread/49515) reconstructed system-triggered 4→8→30 core changes from events and logs. Turbo reached **1,898 previews**. The first alert reportedly arrived 29 hours after the switch. Build CPU alone was $1,498.34 on a $1,552.93 invoice. The owner pinned Standard. Observational data cannot isolate the machine’s effect on speed.
- [Praxia, Nov 30](https://community.vercel.com/t/billing-review-request-4101-build-cpu-minutes-from-a-turbo-machine-assistant-cant-open-a-case/1000000584) attributed 98% of $41.01 to one fixed Turbo project without a recorded switch. Its reported 17,548 CPU minutes price at $61.42 gross. The difference remains unexplained.
- [Paul Main, Oct 19](https://community.vercel.com/t/build-cpu-charges-from-unintended-preview-builds-refund-limit-reached-cant-open-a-billing-case/50993) attributed nearly all a $460.59 receipt to agent previews, then gated non-PR branches and enabled spend controls. [Another developer, Aug 5](https://www.reddit.com/r/nextjs/comments/1vfywcx/paying_more_for_builds_than_for_traffic_and_there/) exhausted the allowance within days pushing three-minute-plus builds before launch.
- [Mento, Jul 14](https://github.com/mento-protocol/frontend-monorepo/issues/515) recorded 381 machine-hours across four apps in two weeks, explicitly questioning how many were charged. [Its PR](https://github.com/mento-protocol/frontend-monorepo/pull/513) excluded dependabot/** across all four while preserving feature previews. [ANYLAND, Mar 9](https://zenn.dev/anyland/articles/f8a3e412661f62) verified that Git rules prevented Renovate previews after replacing an ignored step. Neither isolates bot dollars.
- [Turborepo issue, 2023-10-29](https://github.com/vercel/turborepo/issues/6310) documents new branches building every app despite turbo-ignore. [Current guidance](https://vercel.com/kb/guide/how-reduce-build-costs) favors automatic unaffected-project skipping, then turbo query affected where necessary. Ignored steps still consume deployment and concurrency limits.

## What buildbill must do or show

- WHEN matching an invoice THEN show exact boundaries, gross CPU value, coverage and any unexplained difference separately. Never assume all credit went to builds.
- WHEN one push triggers four projects THEN show each project's preview CPU under that commit and one reconciled subtotal. Mark missing identifiers unavailable.
- WHEN agents push rapidly THEN separate same-branch overlap from many new branches. Recommend queueing for the former and scoped preview rules for the latter. Preserve production and reviewed previews.
- WHEN Turbo dominates THEN show project, first observation, selection evidence, CPU/build and preview share before and after any change. Flag fixed Turbo too. Label historical spend separately from potential savings.

## Gaps in buildbill today

[Local revision](https://github.com/marwanvx/buildbill/tree/a4bf885e6450c90c2199b3097c49856772812871), 2026-12-14. Isolated pnpm demo reproduced 20 CPU minutes, $0.07, two of four covered and one cursoragent ignore rule (README.md:51–62).

- Rolling 30 days or UTC dates, creation-time filtering and one price cannot reproduce Pacific custom dates or historical terms (src/model/window.ts:14–29, src/vercel/deployments.ts:83, src/model/money.ts:9–11). Coverage measures returned builds (src/report/report.ts:19–27). [New Pro teams default to 30-day retention since Oct 9](https://vercel.com/changelog/new-pro-teams-now-default-to-30-day-deployment-retention), so even complete returned data could omit older deployments.
- Six independent totals merge identical branch names across projects. JSON lacks a per-build join. Author falls back to creator (src/analysis/breakdown.ts:8–35, src/report/json.ts:14–27).
- Bot logins pool across projects before branch rules. No queue or monorepo suggestion exists (src/analysis/fixes.ts:14–16,55–85). Machine fixes require observed elastic increases, missing consistently expensive fixed machines (src/analysis/fixes.ts:104–133).

## Open questions

- Which timestamp and timezone assign cross-boundary builds to invoices? Can daily charges expose retained-history gaps?
- How often do agents push under human logins? Can teams share anonymized bot-only before/after totals? HN and X searches yielded no independently usable build-specific figures.
