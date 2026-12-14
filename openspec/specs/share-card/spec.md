# share-card Specification

## Purpose

Produces an image a team can post or paste into a ticket that shows where the build bill went, without any names.

## Requirements

### Requirement: PNG card
`--card <file>` SHALL write a 1200x630 PNG holding the window, the total CPU minutes and cost labelled an estimate, the
coverage, the actor-kind split, the failed-or-canceled and superseded counts, the machine switch count and "buildbill
beta"; the terminal or JSON output SHALL still be printed.

#### Scenario: Card written
- **WHEN** the user runs `buildbill --card out.png` against the mixed-coverage fixtures
- **THEN** out.png starts with the PNG signature, is 1200x630, and the exit code is 0

### Requirement: No names on the card
The card SHALL contain no team, project, branch or login name and no deployment id, with or without `--redact`.

#### Scenario: Names absent
- **WHEN** the card is rendered from fixtures with a branch, a project and a login
- **THEN** none of those strings appears in the card's rendered text (the markup passed to the renderer)

### Requirement: Card failure does not lose the report
When the card cannot be written or rendered, the CLI SHALL still print the report, print one error line naming the
cause class (not the token) and exit 1.

#### Scenario: Unwritable path
- **WHEN** `--card` points into a directory that does not exist
- **THEN** the report is printed, stderr names the card error and the exit code is 1
