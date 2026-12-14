## Findings

**2026-12-14** is the access and test date for all links and observations below. File references are relative to the [inspected checkout](https://github.com/marwanvx/buildbill/tree/a4bf885e6450c90c2199b3097c49856772812871). Recommendations and timing targets are proposals.

1. **Discovery likely starts with a surprise charge (hypothesis).** An [r/nextjs user, Aug 20](https://www.reddit.com/r/nextjs/comments/1vth6x7/has_anyone_experiencing_recent_changes_on_how/) saw build usage spike despite fewer releases. [Vercel Community, Sep–Oct](https://community.vercel.com/t/elastic-build-machines-feedback-thread/49515) documents an alert after Turbo had already run for 29 hours and 1,898 affected preview builds. Try a searchable “Which branches drove my Vercel Build CPU charge?” example in Community answers, Reddit and [pricing guides](https://vibeliftoff.com/guides/vercel-standard-build-minutes-billing/). [HN](https://news.ycombinator.com/item?id=47967508) shows broader pricing interest. Neither that discussion nor [X search](https://x.com/search?q=%22Vercel%22%20%22Build%20CPU%22) established buildbill adoption.

2. **The first blocker precedes authentication.** The [public registry](https://registry.npmjs.org/buildbill) returned HTTP 404 here. On Linux, Node 24.21.0, local-tarball `npx` returned 0.1.0. Public installation remains unverified. [npm](https://docs.npmjs.com/cli/v11/commands/npx/) can prompt to install a missing package. [ccusage](https://ccusage.com/guide/getting-started) gives an immediate daily report via npx. [Infracost](https://www.infracost.io/docs/troubleshooting/) demonstrates saving JSON for CI.

3. **Identity and scope are separate.** A [full-account token](https://vercel.com/docs/rest-api) defaults to a team. Even [personal projects moved to free teams, Jan 2024](https://vercel.com/changelog/2024-01-account-changes). Choose the actual team slug or ID. [Check token scope and expiry](https://vercel.com/docs/rest-api/sdk) before broadening access. [gh auth status](https://cli.github.com/manual/gh_auth_status) tests active credentials. A [GitHub discussion, Apr 13 reply](https://github.com/cli/cli/discussions/9094) illustrates environment credentials overriding login.

4. **SSO changes recovery.** [Pro and Enterprise SAML](https://vercel.com/docs/saml) can require an authenticated session, default lifetime 24 hours. This is a session duration, not a documented PAT lifetime. [Vercel CLI](https://github.com/vercel/vercel/blob/155eacfa16840e68ae54bc50ee72fc8e16733857/packages/cli/src/util/client.ts#L798-L807) reauthenticates on a team-specific SAML error. [Dec 4 OIDC exchange](https://vercel.com/changelog/vercel-cli-supports-oidc-token-exchange) offers short-lived policy-bound CI credentials, with some operations still requiring user tokens.

5. **Use the service period.** [Pro billing FAQ, Jan 9](https://vercel.com/docs/plans/pro-plan/billing) ties renewal to signup or trial end. Regular invoices combine upcoming subscription and prior usage. Threshold invoices can arrive earlier. Check Usage → previous cycle or [Nov 19 billing CLI](https://vercel.com/changelog/vercel-billing-cli-is-now-available) via `vercel billing overview --scope acme` and `vercel billing invoices inspect <INVOICE_ID>`. For the [reported Sep 11–Oct 10 cycle](https://community.vercel.com/t/elastic-build-machines-feedback-thread/49515), assuming whole UTC days, run

   `npx buildbill --team acme --since 2026-09-11 --until 2026-10-10`

   If the exclusive end is Oct 11 00:00 UTC, Oct 10 is the last included day. Compare Build CPU before credits. [Hobby includes Basic, Enterprise pricing is custom](https://vercel.com/pricing). Standard’s included slot ended [Nov 17 for new paid teams](https://vercel.com/changelog/standard-build-billing-new-teams) and [Nov 25 for existing Pro teams](https://vercel.com/changelog/standard-builds-for-existing-pro-teams-have-moved-to-usage-based-billing).

6. **Thousands can take minutes.** [Deployment retrieval limits](https://vercel.com/docs/limits) are 500/user/minute, Enterprise 2,000. At sustained quota, 5,000 details consume about 10 or 2.5 minutes of capacity respectively, plus listing and retries. This is an estimate, not wall time. Check [remaining and reset headers](https://vercel.com/docs/rest-api).

The local [auth search](https://github.com/marwanvx/buildbill/blob/a4bf885e6450c90c2199b3097c49856772812871/src/vercel/auth.ts#L39-L138) defaults to `com.vercel.cli` under `~/Library/Application Support` on macOS and `~/.local/share` on Linux, or `%APPDATA%\com.vercel.cli\Data` on Windows. XDG overrides and legacy paths can change this. File mode checks auth.json first. Auto/keyring reverses the order. The first nonempty token wins even if expired. In CI, explicit team selection skips the user lookup. The tool needs deployment list and detail reads, plus optional team metadata for ID display ([scope tests](https://github.com/marwanvx/buildbill/blob/a4bf885e6450c90c2199b3097c49856772812871/test/cli.test.ts#L133-L220)). GET-only describes buildbill’s behavior. The token can have broader privileges.

## What buildbill must do or show

- WHEN starting on macOS/Linux shells or Windows PowerShell THEN show Node 22+, package identity, install prompt guidance, GET-only access and a sample before requesting credentials. Offer `npx buildbill --help` without login.
- WHEN running in CI THEN inject a target-team token through masked `VERCEL_TOKEN`, pin a verified release and demonstrate `npx --yes buildbill@<version> --team acme --json --redact > report.json`. Never prompt. Fail the CI check on incomplete coverage when requested.
- WHEN the process starts THEN within five seconds show credential source, selected scope and why, exact UTC bounds and listing status on interactive stderr. Respect redaction. Offer `--team` and date overrides.
- WHEN credentials fail THEN distinguish missing, expired and HTTP 401. For an environment override, advise replacing or unsetting it before [vercel login](https://vercel.com/docs/cli/login). For 403/404 suggest checking slug, membership and scope. Mention SSO conditionally. Never echo input.
- WHEN a timeout, network failure or 5xx interrupts listing THEN name the phase, explain that no total was issued and suggest retrying. WHEN only details fail THEN count skipped requests separately from absent CPU fields. Keep diagnostics off JSON stdout.
- WHEN still scanning THEN update every ten seconds with pages, details completed, rough ETA or retry countdown. By 60 seconds give either progress with a narrower rerun command or coverage, estimated CPU and cost, top contributor and one safe action. Distinguish no deployments, unavailable billing and failed requests in JSON and terminal.

## Gaps in buildbill today

- In a temporary copy, `pnpm demo` produced 20 CPU minutes, $0.07, 2/4 covered. 133 focused tests passed. The 1,000-build MSW case took 1.94 seconds with simulated waits (`tools/demo/run.ts:10–31`, `test/cli.test.ts:716–744`). OS paths were simulated outside Linux (`test/auth.test.ts:51–72`).
- `pnpm dev --help` omits the token-forwarding warning in `README.md:122`. Bare `--team` and `--project foo` both yield “unknown option or argument”. Feb 29, 2026 and reversed bounds share one error. All exit 2. Token-flag refusal explains shell history (`src/cli/main.ts:42–57,131–177`).
- Environment wins over file/keyring. Selection proceeds flag → saved → default → unscoped, labeled personal. Scope appears after scanning. Empty results lack recovery advice (`src/vercel/auth.ts:106–138`, `src/cli/main.ts:199–245`, `src/report/terminal.ts:47–61`).
- Rolling 30 days can display 31 dates, hiding partial days. Filtering uses creation time and one rate (`src/model/window.ts:27–29`, `src/report/json.ts:10`, `src/vercel/deployments.ts:83`, `src/model/money.ts:9–11`).
- Missing credentials correctly suggested login or `VERCEL_TOKEN`. An expired saved login suggested reauthentication. HTTP 401 still suggests login even if an environment token overrides it. HTTP 429 says retries happened even when Retry-After exceeds five minutes and the client immediately stops (`src/cli/main.ts:77–93,180–191`, `src/vercel/client.ts:47,119–123`).
- Listing is silent. Four workers report every 100 details on TTY. Retries lack countdowns. Detail 403 becomes unavailable, 401 aborts, three consecutive exhausted 429s stop new requests with partial coverage and exit 0 (`src/cli/main.ts:209–232,257`, `src/vercel/client.ts:94–123,146–150`, `src/vercel/deployment.ts:37–87`, `test/cli.test.ts:440–460`).

## Open questions

- Which timezone and event assign builds crossing renewal? Can deleted deployments explain discrepancies?
- Which minimum team permissions or OIDC policies cover listing and details without user lookup? Can restricted roles silently see a subset?
- Can real Pro and Enterprise teams reproduce invoice lines across November’s transition?
