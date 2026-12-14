# buildbill roadmap (owner's workflow)

Plan: archive/PLAN.md (milestones, why, risks). Evidence: archive/RESEARCH.md. Requirements: openspec/.

## Now
m3-report (openspec/changes/m3-report): tasks 1.1-1.4 and 2.1-2.3 done. Next: 2.4 (refactor check, docs/ARCHITECTURE.md
domain concept **Fix**), then groups 3 (JSON, redaction) and 4 (share card).

Open from m2 (not in m3):
- Branch comes only from `gitSource.ref`; git `meta` keys (`githubCommitRef`) are undocumented in the pinned spec. If real
  runs show many "unavailable" branches, find a citable source for `meta` first.
- The reconciliation exit-1 path is proven only with a mocked breakdown (real data cannot make sums differ).

## Next milestones (each becomes an OpenSpec change via /opsx:propose when the previous one archives)
- m4-release: README with a synthetic-data demo, npm publish with provenance (owner's OK), issue template "Does buildbill
  match your invoice?", launch drafts (owner's OK). Owner decision needed: npm publish.
