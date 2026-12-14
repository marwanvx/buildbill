# Changelog

All notable changes to buildbill. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [0.1.0] - 2026-12-14

### Added

- A read-only beta CLI that estimates Vercel Build CPU costs and shows how many builds had billing data.
  Estimates have yet to be verified against a real invoice.
- Cost breakdowns by project, branch and author, including activity from bots and coding agents.
- Reports of failed, canceled and superseded builds, machine changes and suggested configuration fixes.
- JSON output, optional redaction and a PNG share card without names or deployment IDs.
- Pacific Time billing windows, a peak CPU day, daily JSON totals and a warning when older deployments may be missing.
- Project names on branch rows and separate counts for failed detail requests and missing billing data.
- A pull-request-only preview suggestion for GitHub and GitLab before login and branch rules.
- A suggestion to try enhanced when all billed builds in a project used fixed Turbo and no elastic switch was detected.
- Early team and date information and listing progress on interactive terminals during live scans.
- An explicit `VERCEL_TOKEN` requirement for `--api` to protect saved logins.
- An offline `--demo` report from bundled fixtures, with no token required.

### Fixed

- Count duplicate deployment IDs only once and retry interrupted response bodies.
- Distinguish projects with the same name and keep redacted branch labels consistent across project renames.
- Reject dates before 2000 and team arguments with leading or trailing whitespace.
- Skip team name lookups for redacted reports and after rate limiting.
- Reject `--team` values that contain the Vercel token.
- Withhold suggestions to disable branch deployments when any deployment list entry is unreadable.
- Report an error when a full page of deployments has no pagination cursor or the cursor fails to advance.
- Show only safe error class names for unexpected errors.
- Run the suggested `ignoreCommand` only when `VERCEL_ENV` is `preview`, and count only preview builds toward it.
- Accept only HTTP and HTTPS URLs for `--api`.
- Include an estimate disclaimer in JSON reports and on share cards.
- Label demo cards “Sample data”.
