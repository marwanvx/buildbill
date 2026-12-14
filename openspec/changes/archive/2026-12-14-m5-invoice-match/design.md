# Design

## Context
The terminal and JSON share one report built from the deployment list and detail reads.
See [the proposal](proposal.md) for the comparison users need.

## Goals / Non-Goals
Keep daily totals and coverage consistent across outputs. Use the existing oracle and avoid invoice and PR lookups.

## Decisions
- Resolve Pacific midnights independently because daylight saving changes the length of a day.
  Group by creation date and price each day's summed CPU once.
- Keep failed reads distinct from loaded details without CPU so users can see what a retry might recover.
- Qualify branch labels before redaction. Use project IDs for fixes when a name could identify multiple projects.
- Require an explicit environment token for custom servers to protect saved logins.
  The demo uses local fixture responses through the same report path, with the clock fixed at the sample window end.

## Risks / Trade-offs
Deleted deployments can leave gaps even with full coverage of returned builds. Live terminal reports warn on older windows.
PR state is unknown, so the preview preset shows an upper bound. Fixed Turbo totals describe prior usage only.
