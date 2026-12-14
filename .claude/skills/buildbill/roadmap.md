# buildbill roadmap (owner's workflow)

Plan: archive/PLAN.md (milestones, why, risks). Evidence: archive/RESEARCH.md. Requirements: openspec/.

## Now
m0-foundation is archived (openspec/changes/archive/2026-12-14-m0-foundation; specs in openspec/specs). Next: propose
m1-deployments with /opsx:propose, then work its tasks.

Carry into m1 (found in m0, not yet built):
- Client retry differs from the Vercel CLI: it retries only 429 with a numeric Retry-After. Pin the CLI's
  `util/response-error.ts` and port its Retry-After parsing and the 5xx/network retry (async-retry, 1/2/4 s).
- `--team` (teamId) is not wired into the CLI; the client already accepts teamId.
- docs/ARCHITECTURE.md module/domain sections still describe the planned design; rewrite them as m1 builds the modules.

## Next milestones (each becomes an OpenSpec change via /opsx:propose when the previous one archives)
- m1-deployments: list a team's deployments in a time window (pagination, team scope, 429), fetch billing fields per
  deployment, coverage count. Oracle: Vercel CLI `list` and `inspect`.
- m2-analysis: cost per build (integer math, cited price), groupings (branch, author, actor kind, project, target,
  machine), ghost-build and machine-switch detection, reconciliation invariants.
- m3-report: terminal report, `--json`, fix suggestions (ignored build step, git deployment settings, machine
  setting), share card PNG (satori vs Takumi decided by a test), `--redact`.
- m4-release: README with a synthetic-data demo, npm publish with provenance (owner's OK), issue template "Does buildbill
  match your invoice?", launch drafts (owner's OK). Owner decision needed: npm publish.
