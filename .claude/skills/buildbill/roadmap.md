# buildbill roadmap (owner's workflow)

Plan: archive/PLAN.md (milestones, why, risks). Evidence: archive/RESEARCH.md. Requirements: openspec/.

## Now
m1-deployments is proposed (openspec/changes/m1-deployments): work its tasks in order, one PR each. m0's carry-overs
are tasks there (retry port 1.1, `--team` 2.3, ARCHITECTURE rewrite 2.5).

## Next milestones (each becomes an OpenSpec change via /opsx:propose when the previous one archives)
- m1-deployments: list a team's deployments in a time window (pagination, team scope, 429), fetch billing fields per
  deployment, coverage count. Oracle: Vercel CLI `list` and `inspect`.
- m2-analysis: cost per build (integer math, cited price), groupings (branch, author, actor kind, project, target,
  machine), ghost-build and machine-switch detection, reconciliation invariants.
- m3-report: terminal report, `--json`, fix suggestions (ignored build step, git deployment settings, machine
  setting), share card PNG (satori vs Takumi decided by a test), `--redact`.
- m4-release: README with a synthetic-data demo, npm publish with provenance (owner's OK), issue template "Does buildbill
  match your invoice?", launch drafts (owner's OK). Owner decision needed: npm publish.
