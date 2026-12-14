# Security

buildbill handles a Vercel access token that can read and modify your team. It only uses the token for GET requests
to the Vercel API, or to the `--api` server you choose. It never writes the token to disk or to any output.

## Reporting a vulnerability

Please report privately through [GitHub's vulnerability reporting](https://github.com/marwanvx/buildbill/security/advisories/new)
rather than in a public issue. Include the buildbill version, the command, and what leaked or what was reachable.
Don't include a real token. You should get a reply within a week.

Examples that are in scope:

- the token, or part of it, shows up in stdout, stderr, JSON, the PNG card or an error message
- any request other than GET, or the token sent to a host other than the Vercel API or the `--api` server
- `--redact` or `--card` output that still contains a team, project, branch or login name, or a deployment ID

## Supported versions

Only the latest release gets fixes. Releases are published from GitHub Actions with
[npm provenance](https://docs.npmjs.com/generating-provenance-statements), so you can confirm that a tarball was built
from this repository with `npm audit signatures`.
