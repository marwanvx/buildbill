# buildbill roadmap (owner's workflow)

Plan: archive/PLAN.md (milestones, why, risks). Evidence: archive/RESEARCH.md. Requirements: openspec/.

## Now
m2-analysis is archived (openspec/changes/archive/2026-12-14-m2-analysis; specs build-cost, cost-breakdown,
waste-signals). Next: propose m3-report with /opsx:propose, then work its tasks.

Carry into m3 (found in m2, not yet built):
- A saved or default team prints as its id (`team_…`); the slug needs `GET /v2/teams/{idOrSlug}` (CLI get-team-by-id-or-slug, not pinned).
- Branch comes only from `gitSource.ref`; git `meta` keys (`githubCommitRef`) are undocumented in the pinned spec. If real
  runs show many "unavailable" branches, find a citable source for `meta` first.
- The reconciliation exit-1 path is proven only with a mocked breakdown (real data cannot make sums differ).

## Next milestones (each becomes an OpenSpec change via /opsx:propose when the previous one archives)
- m3-report: terminal report, `--json`, fix suggestions (ignored build step, git deployment settings, machine
  setting), share card PNG (satori vs Takumi decided by a test), `--redact`.
- m4-release: README with a synthetic-data demo, npm publish with provenance (owner's OK), issue template "Does buildbill
  match your invoice?", launch drafts (owner's OK). Owner decision needed: npm publish.
