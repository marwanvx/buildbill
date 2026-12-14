# m3-report

## Why
m2 prints correct numbers as plain lines, but the people in archive/RESEARCH.md needed the config line that stops the
waste, a result they could script or post, and a way to share it without leaking branch or customer names. m3
delivers the report that makes buildbill worth running: fixes, `--json`, a share card and `--redact`.

## What Changes
- Terminal report: a header with the team slug (not `team_…`), the total, then **Fixes**, then breakdowns, waste
  signals and machine switches; colors only on a TTY without `NO_COLOR`.
- Fix suggestions, each with the CPU minutes and cost of the builds it addresses:
  - bot and coding-agent preview builds → an `ignoreCommand` keyed on the commit author login;
  - other costly preview branches → `git.deploymentEnabled` with those branch names set to `false`;
  - an elastic move to a bigger machine → the project's fixed build machine setting.
- `--json`: one versioned JSON object on stdout with every number as an integer and every row (no top-5 cut).
- `--redact`: team, project, branch and login names become stable placeholders in every output.
- `--card <file>`: a 1200x630 PNG with the window, total, coverage, actor-kind split and signal counts; no names.

## Capabilities

### New Capabilities
- `terminal-report`: layout, section order and color rules of the terminal output.
- `fix-suggestions`: which fixes are suggested, their exact config text and the CPU they address.
- `json-report`: the `--json` output contract.
- `redaction`: `--redact` placeholders across all outputs.
- `share-card`: the `--card` PNG.

### Modified Capabilities
- `deployment-listing`: the scope line names a team by its slug.

## Impact
- Code: src/report (report object, terminal, json, card, redaction), src/analysis (fixes), src/vercel (team lookup),
  src/cli (flags).
- Oracle sources (docs/ORACLE.md): Vercel CLI `packages/config/src/types.ts` (`git.deploymentEnabled`,
  `ignoreCommand`) and `packages/cli/src/util/teams/get-team-by-id-or-slug.ts` with its test, same pinned commit;
  OpenAPI `GET /v2/teams/{teamId}` (`slug`) and `PATCH /v9/projects/{idOrName}` (`resourceConfig.buildMachineSelection`,
  `resourceConfig.buildMachineType`); reference pages for `VERCEL_GIT_COMMIT_AUTHOR_LOGIN` and the ignored build step
  exit codes.
- One new dependency for the PNG (satori + resvg or @takumi-rs/core, chosen by a render test) and one bundled OFL font.

## Out of scope
Applying any fix (buildbill stays read-only), fetching project settings to check whether a fix is already in place,
savings claims beyond "addresses", HTML output, caching, and npm publishing (m4).
