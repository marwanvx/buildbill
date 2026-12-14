# buildbill roadmap (owner's workflow)

Plan: archive/PLAN.md (milestones, why, risks). Evidence: archive/RESEARCH.md. Requirements: openspec/.

## Now
m1-deployments is archived (openspec/changes/archive/2026-12-14-m1-deployments; specs in openspec/specs). Next: propose
m2-analysis with /opsx:propose, then work its tasks.

Carry into m2 (found in m1, not yet built):
- The detail fetch returns only coverage counts; m2 keeps each deployment's parsed billing (src/vercel/deployment.ts).
- Attribution fields (branch, author, creator, project) are not read or registered yet; register them in fields.ts first.
- A saved or default team prints as its id (`team_…`); the slug needs `GET /v2/teams/{idOrSlug}` (CLI get-team-by-id-or-slug, not pinned).

## Next milestones (each becomes an OpenSpec change via /opsx:propose when the previous one archives)
- m2-analysis: cost per build (integer math, cited price), groupings (branch, author, actor kind, project, target,
  machine), ghost-build and machine-switch detection, reconciliation invariants.
- m3-report: terminal report, `--json`, fix suggestions (ignored build step, git deployment settings, machine
  setting), share card PNG (satori vs Takumi decided by a test), `--redact`.
- m4-release: README with a synthetic-data demo, npm publish with provenance (owner's OK), issue template "Does buildbill
  match your invoice?", launch drafts (owner's OK). Owner decision needed: npm publish.
