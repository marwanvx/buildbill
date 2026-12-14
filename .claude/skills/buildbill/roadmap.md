# buildbill roadmap (owner's workflow)

Plan: archive/PLAN.md (milestones, why, risks). Evidence: archive/RESEARCH.md. Requirements: openspec/.

## Now
m4-release (openspec/changes/m4-release): proposed. Next: group 1 (LICENSE and metadata, `pnpm demo`, README,
issue forms), then 2.1 release workflow. 2.2 (npm trusted publisher, tag `v0.1.0`) waits for the owner's OK.

Open from m2 (not in m3):
- Branch comes only from `gitSource.ref`; git `meta` keys (`githubCommitRef`) are undocumented in the pinned spec. If real
  runs show many "unavailable" branches, find a citable source for `meta` first.
- The reconciliation exit-1 path is proven only with a mocked breakdown (real data cannot make sums differ).

## Next milestones
None planned after m4-release; the next work comes from invoice-match reports.
