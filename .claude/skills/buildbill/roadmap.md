# buildbill roadmap (owner's workflow)

Plan: archive/PLAN.md (milestones, why, risks). Evidence: archive/RESEARCH.md. Requirements: openspec/.

## Now
m3-report is proposed (openspec/changes/m3-report: terminal-report, fix-suggestions, json-report, redaction,
share-card, plus the team slug in deployment-listing). Next: apply task 1.1, one PR per task.

Open from m2 (not in m3):
- Branch comes only from `gitSource.ref`; git `meta` keys (`githubCommitRef`) are undocumented in the pinned spec. If real
  runs show many "unavailable" branches, find a citable source for `meta` first.
- The reconciliation exit-1 path is proven only with a mocked breakdown (real data cannot make sums differ).

## Next milestones (each becomes an OpenSpec change via /opsx:propose when the previous one archives)
- m4-release: README with a synthetic-data demo, npm publish with provenance (owner's OK), issue template "Does buildbill
  match your invoice?", launch drafts (owner's OK). Owner decision needed: npm publish.
