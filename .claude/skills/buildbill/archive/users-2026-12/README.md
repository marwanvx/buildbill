# User research, 2026-12-14

Five Codex agents researched who uses buildbill, why, when, and what they expect. Each report has cited evidence,
WHEN/THEN expectations and gaps measured against commit a4bf885: personas.md, pain.md, journey.md, output.md, trust.md.
The lead checked these key claims against Vercel's pages on 2026-12-14: Usage custom dates use full days in Pacific
Time; the "pull requests only" Ignored Build Step preset (2026-11-17) skips previews for branches without an open PR;
new Pro teams default to 30-day deployment retention.

## What follows for buildbill
- Trigger: a spend alert, a threshold invoice or a renewal invoice after the Standard included slot ended (Nov 17/25)
  or after an elastic move to Turbo or 14 vCPU. The question is "which pushes made this project expensive".
- Invoice match needs Vercel's day boundary (Pacific Time) and the billing cycle (it starts at signup, not on the 1st).
  buildbill uses UTC days, and deployments older than 30 days may be deleted on new Pro teams.
- For agent previews the first fix to suggest is the built-in "pull requests only" preset; `ignoreCommand` comes second.
- Same-named branches (`main`) are pooled across projects; agencies and monorepos need project x branch.
- A fixed Turbo machine never shows a switch, so it gets no fix.
- Failed detail reads and missing CPU both show as "unavailable"; users need to tell them apart.
- `--api` sends the saved login token to any host; only an explicit `VERCEL_TOKEN` should go to a custom host.
- First minute: listing is silent and the scope prints only after the scan.
- Trust: provenance plus a demo that needs no token (`--demo`) before anyone hands over a token.
- Competition: Vercel Usage groups by project only; a Vercel Labs agent skill (open PR) samples billed CPU per project.
