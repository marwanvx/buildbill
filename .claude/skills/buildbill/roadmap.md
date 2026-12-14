# buildbill roadmap (owner's workflow)

Plan: archive/PLAN.md (milestones, why, risks). Evidence: archive/RESEARCH.md. Requirements: openspec/.

## Now
m2-analysis is proposed (openspec/changes/m2-analysis): work its tasks in order (group 1 → 2 → 3).

Carry into m3: a saved or default team prints as its id (`team_…`); the slug needs `GET /v2/teams/{idOrSlug}` (CLI
get-team-by-id-or-slug, not pinned).

## Next milestones (each becomes an OpenSpec change via /opsx:propose when the previous one archives)
- m3-report: terminal report, `--json`, fix suggestions (ignored build step, git deployment settings, machine
  setting), share card PNG (satori vs Takumi decided by a test), `--redact`.
- m4-release: README with a synthetic-data demo, npm publish with provenance (owner's OK), issue template "Does buildbill
  match your invoice?", launch drafts (owner's OK). Owner decision needed: npm publish.
