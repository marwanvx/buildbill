# Plan

## Goal
`npx buildbill`: in under a minute, a Vercel team sees which branches, authors, bots and machine changes made their
Build CPU bill, and the exact config line that stops the waste. Read-only, no signup, open source.

## Why this wins
Four people posted surprise build bills of $440-$1,553 on the Vercel Community between 2026-09-21 and 2026-11-10;
the only workaround is hand-joining exports, and no tool does it (archive/RESEARCH.md).

## Strategy
1. Oracle first: the pinned Vercel CLI source and tests define every billing field and number (docs/ORACLE.md).
2. Strict rules instead of a live account (AGENTS.md): cited fields, oracle-only fixtures, unavailable-not-inferred,
   integer money, reconciliation, read-only, beta until a user confirms an invoice match.
3. Vertical milestones m0-m4 (roadmap.md), each an OpenSpec change with test-checkable scenarios.
4. Current dependencies only, each for a capability we use; Node built-ins first.

## Risks
- Vercel ships per-branch cost in its dashboard: our edge is fixes, bots and agents attribution, and machine-switch history.
- Billing fields change: weekly drift job; pins keep tests stable.
- Totals wrong for some accounts: beta label, coverage shown, invoice-match issue template.
