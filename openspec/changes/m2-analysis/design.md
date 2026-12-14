# Design

## Context
m1 lists deployments (`/v7/deployments`, uid and createdAt only) and fetches each detail (`/v13/deployments/{uid}`),
but `fetchCoverage` keeps only counts. The list item documents the attribution fields (`attribution`, `creator`,
`gitSource`, `name`, `projectId`, `target`, `source`); the detail documents the billing, machine and state fields
(`readyState`, `ready`). Git `meta` keys (`githubCommitRef` …) are `additionalProperties` in the pinned spec, so the
contract cannot cite them: branch comes from `gitSource.ref`.

## Goals / Non-Goals
**Goals:** exact integer CPU and money per build; six reconciling breakdowns; waste signals from documented fields
only; output a test can snapshot.
**Non-Goals:** report layout, `--json`, fixes (m3); project settings fetch; plan-included usage; caching.

## Decisions
- **One Build record per counted deployment** (src/model): list attribution + detail billing/state/machine, every field
  optional, plus `charge`: `{ kind: "billed", cpuMs }` or `{ kind: "unavailable" }`. src/vercel builds it; src/analysis
  only reads it (pure functions, no I/O). `fetchCoverage` becomes the detail fetch that returns Builds; coverage is
  derived from them. Alternative: re-fetch per analysis: wasteful, rejected.
- **Money.** `CpuMs` and `MicroUsd` branded integers. `PRICE_MICRO_USD_PER_CPU_MINUTE = 3_500` in one file with the
  pricing URL and check date. `microUsd(cpuMs) = floor((cpuMs * 3_500 + 30_000) / 60_000)` (half up), computed from a
  group's CPU sum, never by adding rounded per-build money. Reconciliation is checked in CpuMs (exact); printed money
  of rows may differ from the total by display rounding, so only CPU is asserted equal. Sums stay below 2^53: 1,000,000
  builds x 1 CPU day is 8.6e13 ms; the sum asserts `Number.isSafeInteger`.
- **Display.** CPU minutes with one decimal (`cpuMs / 60_000`, as inspect's `formatCpuMinutes` divides), dollars
  with two decimals, `Intl.NumberFormat("en-US")`.
- **Breakdown key extraction** is one table of `{ name, key(build) }` for the six dimensions; `undefined` key → the
  "unavailable" row. Rows sorted by CPU desc, then key. A failed reconciliation throws `ReconciliationError` → exit 1.
- **Actor rules** are an ordered list of predicates in src/analysis/actor.ts; the coding-agent login list is a
  `readonly` table of `{ login, source }` with a public URL per entry (research in task 2.2; any login without a
  page showing agent commits under it is left out). Logins compared case-insensitively.
- **Superseded:** group billed builds by (projectId ?? name, branch); A is superseded if a deployment of the same
  group (billed or not) has `createdAt` in (A.createdAt, A.ready). O(n log n) by sorting per group.
- **Machine switch key:** `purchaseType` + `cores`; a missing field in a build with `buildMachine` makes that build
  skipped. Project key `projectId ?? name`; printed with `name`.
- **Fixtures:** list items generated from the `/v7/deployments` item schema (attribution, creator, gitSource variants),
  detail bodies from the inspect fixtures plus `readyState`/`ready` from the `/v13` schema; each file names its
  source as the m1 fixtures do.

## Risks / Trade-offs
- [Real list items lack `gitSource` or `attribution` for some git deployments] → the "unavailable" rows show it with
  counts; the invoice-match issue (m4) is where real data corrects this; `meta` stays out until a source documents it.
- [Price differs by plan or region ("starts at")] → every money figure is labelled an estimate at the named price;
  CPU minutes are the primary number.
- [Coding-agent logins change] → one table with sources; unknown logins fall to bot/human by the generic rules.
- [Superseded misfires when Vercel reuses a build] → only builds with their own billed CPU are counted.
