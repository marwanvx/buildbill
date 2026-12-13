# Research and evidence (collected 2026-12-13)

## Pain (Vercel Community, read in full)
- 2026-10-05, $651.98 build CPU from branches never meant to deploy: https://community.vercel.com/t/651-in-build-cpu-charges-after-repeatedly-trying-to-disable-automatic-builds/50240
- 2026-10-19, $460.59, coding agents pushing branches, refund limit reached: https://community.vercel.com/t/build-cpu-charges-from-unintended-preview-builds-refund-limit-reached-cant-open-a-billing-case/50993
- 2026-11-10, $439.53, Turbo machines on by default: https://community.vercel.com/t/turbo-build-machines-enabled-by-default-on-pro-440-in-build-charges-i-never-opted-into/1000000155
- 2026-09-21 onward, Elastic Build Machines feedback thread (about 14x build cost after an unannounced move to turbo): https://community.vercel.com/t/elastic-build-machines-feedback-thread/49515

## Competitors (checked 2026-12-13)
- Aniket-508/vercel-doctor (82 stars): scans Next.js source for costly patterns; never reads deployments or bills.
- Vantage, DoiT: paid FinOps; Vercel cost by service/project, not per branch or actor.
- Vercel: usage dashboard, `vercel billing usage` (project/region), per-deployment `vc inspect`, spend alerts.
- GitHub (17 queries), npm and web: no per-branch build-cost tool. npm name `buildbill` was free.

## API facts
- Changelog 2026-09-21: per-deployment billable duration and CPU minutes in dashboard, `vc inspect` and REST API.
- Field names only in the Vercel CLI inspect source/tests (docs/ORACLE.md); not in the OpenAPI spec.
- OpenAPI has buildMachine.purchaseType enum (14cpu-28gb, basic, enhanced, standard, turbo) and project elastic fields.
