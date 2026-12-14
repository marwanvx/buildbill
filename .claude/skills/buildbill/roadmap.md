# buildbill roadmap (owner's workflow)

Plan: archive/PLAN.md (milestones, why, risks). Evidence: archive/RESEARCH.md. Requirements: openspec/.

## Now
m3-report archived (2026-12-14): `--json` (docs/JSON.md), `--redact`, `--card` (@takumi-rs/core, bundled Inter), fixes.
Next: propose m4-release with /opsx:propose.

Open from m2 (not in m3):
- Branch comes only from `gitSource.ref`; git `meta` keys (`githubCommitRef`) are undocumented in the pinned spec. If real
  runs show many "unavailable" branches, find a citable source for `meta` first.
- The reconciliation exit-1 path is proven only with a mocked breakdown (real data cannot make sums differ).

## Next milestones (each becomes an OpenSpec change via /opsx:propose when the previous one archives)
- m4-release: README with a synthetic-data demo and the `--card`, `--json`, `--redact` sections, npm publish with provenance (owner's OK), issue template "Does buildbill
  match your invoice?", launch drafts (owner's OK). Owner decision needed: npm publish.
