## Findings

**2026-12-14.** My strongest candidate for first use is the Pro owner who can change preview settings immediately. The strongest recurring use looks like an engineering team checking whether a change worked. These are hypotheses. Sources document problems and decisions, not buildbill adoption. Italic questions are reconstructed in the user's voice. Roles, triggers, decisions, cadence and trust criteria beyond the cited observations are hypotheses. “Checked” means access date.

1. **Solo developer on Pro.** A [solo founder, 2026-10-18](https://community.vercel.com/t/automatic-refund-limit-blocks-review-of-unintended-build-cpu-minutes-charges-pro-solo-founder/50946) reported $468 across two invoices, roughly 3,500 previews on AI-created PR branches and a normal $30–50 month. They restricted builds to production/staging and chose Standard. *I set a budget. Which pushes still cost me money?* Run on the spike email or invoice, again after the next coding session. Trust requires a named branch, coverage and a reversible fix. A PR-only rule alone could leave this workload intact.

2. **Startup engineering lead.** [NFW Web Studio, 2026-12-07](https://www.nfw.run/blog/vercel-pro-plan-costs) saw $25.35 usage against $20 credit, cut a daily redeploy, restricted branches and downsized. [Developers on Reddit, 2026-10-10](https://www.reddit.com/r/vercel/comments/1x29w0m/after_a_surprise_bill_did_you_leave_vercel_or/) weighed migration against features and effort. Startup analogy, not a founder interview. *The CFO wants to know why costs rose. Can we keep previews and stay here?* Compare weekly through a release, then monthly. Try removing redundant builds before migrating. Trust comparable periods and cost per build. Abandon if every preview counts as waste.

3. **Platform/DevOps.** [Mento’s migration proposal, 2026-07-14](https://github.com/mento-protocol/frontend-monorepo/issues/515) required checking actual charges before moving compilation to Actions. Its four projects showed 381 machine-hours. [Elastic added automatic 14-vCPU selection, 2026-12-04](https://vercel.com/changelog/elastic-build-machines-can-now-select-a-14-vcpu-machine). *Usage jumped. Did we push more, or did the machines change?* Run nightly and after a switch. Decide whether to pin, benchmark or move compilation. Trust timestamped deployment evidence. Reject machine-hours treated as billed CPU or guaranteed savings.

4. **Agency with many client projects.** An [agency respondent, 2025-03-30](https://www.reddit.com/r/vercel/comments/1jnivx7) described pooling clients on one team and upgrading packages when quotas were exceeded. Older, directly relevant evidence. *Which client ate our hosting margin, and what can I show them?* Run at monthly close and renewal. Reprice the retainer or separate the team. Trust a complete project allocation with stable IDs. One other client's name or spend in the export kills adoption.

5. **Finance/operations, likely a report recipient.** [Spend Management, checked 2026-12-14](https://vercel.com/docs/spend-management) supports budget emails at 50%, 75% and 100%. [Vercel, 2026-02-19](https://vercel.com/changelog/access-billing-usage-cost-data-api) offers daily FOCUS charges. This persona rests on workflow evidence. *The 75% alert arrived. How much is builds, and what actually hits the card?* Ask engineering at thresholds and month-end. Revise forecast or investigate a discrepancy. Trust a dated comparison with billing records. Reject estimates presented as payable amounts. A [10× bill on HN, checked 2026-12-14](https://news.ycombinator.com/item?id=49732873) involved crawler requests to a preview, a different cost driver.

6. **Open-source maintainer with bots.** [Mento, 2026-07-14](https://github.com/mento-protocol/frontend-monorepo/issues/515) had disabled Dependabot previews while requiring previews for affected apps on trusted contributor PRs. *Can I skip the dependency flood without losing review links?* Run after a bot batch and after CI changes. Exclude selected bots. Trust explicit login matches and production safeguards. Reject blanket branch shutdown or instructions requiring secrets in forks.

7. **Team adopting coding agents.** A [social enterprise, 2026-10-19](https://community.vercel.com/t/build-cpu-charges-from-unintended-preview-builds-refund-limit-reached-cant-open-a-billing-case/50993) reported a $460.59 receipt mostly from agent previews and gated branches without PRs. [Vercel’s preset, 2026-11-17](https://vercel.com/changelog/pull-request-only-preset-now-available-for-preview-builds) skips those previews before CPU consumption on GitHub/GitLab. *Which agent pushes bought us a reviewable preview?* Baseline before rollout, weekly per pilot, then monthly. Choose PR-only versus selective exclusions. Trust visible evidence per tool. Abandon if human commits become proof of unassisted work.

## What buildbill must do or show

Proposed acceptance tests, in persona order.

- WHEN only two of four deployments have billing data THEN show 2/4, two unavailable and the observed subtotal beside the selected UTC dates.
- WHEN comparing release weeks THEN show each project's build count, CPU per billed build, coverage and cost delta. Separate failed and superseded signals and disclose overlap.
- WHEN Elastic changes 8 to 14 cores THEN show project, time, first deployment ID, selection evidence and before/after CPU per build in JSON. Label affected spend separately from potential savings.
- WHEN two clients both build main THEN isolate each client's projects before redaction. Include no other client's totals, fixes or identifiers.
- WHEN finance receives a report THEN show gross Build CPU, [starting rate, checked 2026-12-14](https://vercel.com/docs/pricing), exclusions and any unmatched amount if actual charges are supplied. Without them mark net payable unknown.
- WHEN Dependabot and a contributor both open PRs THEN offer a Dependabot-only preview exclusion with production and contributor previews preserved.
- WHEN agent pushes include open PRs THEN explain which pushes a PR-only preset would retain. If PR state is absent, leave savings unknown.

## Gaps in buildbill today

Checked 2026-12-14 at [a4bf885](https://github.com/marwanvx/buildbill/tree/a4bf885e6450c90c2199b3097c49856772812871). Fixture run only.

- `pnpm demo` showed 20 CPU minutes, $0.07 and 2/4 coverage. Its Cursor fix addressed $0.03. [README.md:48–63](https://github.com/marwanvx/buildbill/blob/a4bf885e6450c90c2199b3097c49856772812871/README.md#L48-L63). [src/report/report.ts:19–32](https://github.com/marwanvx/buildbill/blob/a4bf885e6450c90c2199b3097c49856772812871/src/report/report.ts#L19-L32) supplies one window and one rate, without invoice reconciliation or comparison.
- [src/analysis/breakdown.ts:100–112](https://github.com/marwanvx/buildbill/blob/a4bf885e6450c90c2199b3097c49856772812871/src/analysis/breakdown.ts#L100-L112) reconciles independent dimensions. [src/report/json.ts:10–27](https://github.com/marwanvx/buildbill/blob/a4bf885e6450c90c2199b3097c49856772812871/src/report/json.ts#L10-L27) lacks project-by-branch detail and per-project coverage. [docs/JSON.md:6–10](https://github.com/marwanvx/buildbill/blob/a4bf885e6450c90c2199b3097c49856772812871/docs/JSON.md#L6-L10) preserves totals and ranks aliases by CPU, unsuitable for client isolation or longitudinal identity.
- [src/analysis/actor.ts:10–75](https://github.com/marwanvx/buildbill/blob/a4bf885e6450c90c2199b3097c49856772812871/src/analysis/actor.ts#L10-L75) recognizes Cursor, Codex, Claude, v0, Devin and Copilot signals but combines them. [src/analysis/fixes.ts:54–85](https://github.com/marwanvx/buildbill/blob/a4bf885e6450c90c2199b3097c49856772812871/src/analysis/fixes.ts#L54-L85) pools eligible logins across projects without testing PR state. [Lines 104–135](https://github.com/marwanvx/buildbill/blob/a4bf885e6450c90c2199b3097c49856772812871/src/analysis/fixes.ts#L104-L135) total affected machine spend without measuring a cheaper alternative.

## Open questions

- Can consenting Pro owners reconcile billed CPU against the same invoice window, including missing deployments?
- Would finance accept a redacted summary, or require project IDs and a daily charges export?
- Which agents appear under personal logins, and which previews did reviewers ever open?
