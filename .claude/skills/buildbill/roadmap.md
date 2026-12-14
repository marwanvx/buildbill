# buildbill roadmap (owner's workflow)

Plan: archive/PLAN.md (milestones, why, risks). Evidence: archive/RESEARCH.md. Requirements: openspec/.

## Now
m0-foundation (openspec/changes/m0-foundation): group 1 and task 2.1 done; next is 2.2 (field registry and `pnpm contract`).
Task 3.1 must also read the token from the OS keyring (Vercel CLI cred-storage), not only from `auth.json`.

## Next milestones (each becomes an OpenSpec change via /opsx:propose when the previous one archives)
- m1-deployments: list a team's deployments in a time window (pagination, team scope, 429), fetch billing fields per
  deployment, coverage count. Oracle: Vercel CLI `list` and `inspect`.
- m2-analysis: cost per build (integer math, cited price), groupings (branch, author, actor kind, project, target,
  machine), ghost-build and machine-switch detection, reconciliation invariants.
- m3-report: terminal report, `--json`, fix suggestions (ignored build step, git deployment settings, machine
  setting), share card PNG (satori vs Takumi decided by a test), `--redact`.
- m4-release: README with a synthetic-data demo, npm publish with provenance (owner's OK), issue template "Does buildbill
  match your invoice?", launch drafts (owner's OK). Owner decision needed: npm publish.
