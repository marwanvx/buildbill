# buildbill roadmap (owner's workflow)

Plan: archive/PLAN.md (milestones, why, risks). Evidence: archive/RESEARCH.md. Requirements: openspec/.

## Now
m4-release (openspec/changes/m4-release): all code tasks done (LICENSE, README with a checked demo, issue forms,
release.yml with provenance, launch drafts in launch.md). Waiting on the owner for 2.2:
1. publish a bootstrap prerelease by hand (npm requires the package to exist before trusted publishing; the name was
   free on 2026-12-14), 2. add the trusted publisher on npmjs.com, 3. push tag `v0.1.0` (CONTRIBUTING "Releasing").
Then: verify `npx buildbill@0.1.0 --version` and provenance, date CHANGELOG, tick 2.2/2.3, archive m4-release,
owner posts launch.md.

Open from m2 (not in m3):
- Branch comes only from `gitSource.ref`; git `meta` keys (`githubCommitRef`) are undocumented in the pinned spec. If real
  runs show many "unavailable" branches, find a citable source for `meta` first.
- The reconciliation exit-1 path is proven only with a mocked breakdown (real data cannot make sums differ).

## Next milestones
- m5-invoice-match (proposal pending the owner's call on timing; evidence in archive/users-2026-12/README.md):
  Pacific-Time days and a billing-cycle window, retention caveat, project x branch, "pull requests only" preset as the
  first agent fix, failed-read vs missing-CPU split, `--api` only with an explicit `VERCEL_TOKEN`, early scope and
  listing progress, fixed-Turbo signal, daily totals in JSON, `--demo` without a token.
