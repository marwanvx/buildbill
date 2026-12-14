import { writeFile } from "node:fs/promises";
import { constants } from "node:os";
import { setTimeout as wait } from "node:timers/promises";
import { parseArgs } from "node:util";
import { ReconciliationError } from "../analysis/breakdown.ts";
import { resolveWindow } from "../model/window.ts";
import { renderCard } from "../report/card.ts";
import { toJson } from "../report/json.ts";
import { redact } from "../report/redact.ts";
import { reportOf } from "../report/report.ts";
import { clean, renderReport } from "../report/terminal.ts";
import { formatInteger, formatWindow } from "../report/text.ts";
import { type AuthDeps, discoverToken, savedTeamId } from "../vercel/auth.ts";
import {
  type ClientOptions,
  createClient,
  type TeamScope,
  VercelApiError,
} from "../vercel/client.ts";
import { fetchBuilds } from "../vercel/deployment.ts";
import { DeploymentListError, listDeployments } from "../vercel/deployments.ts";
import { teamDisplayName } from "../vercel/team.ts";
import { fetchUser } from "../vercel/user.ts";
import { demoFetch, demoLabel } from "./demo.ts";

export function useColor(isTTY: boolean | undefined, noColor: string | undefined): boolean {
  return isTTY === true && noColor === undefined;
}

export interface CliDeps {
  color: boolean;
  stderrIsTTY: boolean;
  version: string;
  stdout(text: string): void;
  stderr(text: string): void;
  auth: AuthDeps;
  /** test seams of the HTTP client: no real sleeping or waiting */
  client?: Pick<ClientOptions, "sleep" | "timeoutMs" | "retries">;
  /** milliseconds since the epoch; tests fix the default window */
  now?: () => number;
}

const USAGE = `Usage: buildbill [options]

Shows where a Vercel team's Build CPU bill went (beta: estimates from each build's billed CPU time, not yet checked against an invoice).

Options:
  --demo          Show fixed sample data offline without a token
  --since <date>  First day in Pacific Time, YYYY-MM-DD (default: 29 days before the last day)
  --until <date>  Last day in Pacific Time, inclusive, YYYY-MM-DD (default: now)
  --team <value>  Team id (team_...) or slug (default: the team vercel switch saved, else your default team, else your personal account)
  --api <url>     Custom API URL (requires nonempty VERCEL_TOKEN for that server, never uses your saved Vercel login)
  --json          Print the full report as JSON
  --card <file>   Write a 1200x630 PNG without names or deployment IDs
  --redact        Hide team, project, branch and login names and deployment IDs
  --version       Print the version
  --help          Print this help

Without --api the token comes from VERCEL_TOKEN or from \`vercel login\`. It is never accepted as a flag.
`;

// Only emit known codes, never a renderer-supplied message, path or arbitrary code.
function cardCause(err: unknown): string {
  if (!(err instanceof Error)) return "unknown";
  if ("code" in err && typeof err.code === "string") {
    const { code } = err;
    if (
      Object.hasOwn(constants.errno, code) ||
      code === "ERR_MODULE_NOT_FOUND" ||
      code === "MODULE_NOT_FOUND"
    )
      return code;
  }
  return errorName(err);
}

function errorName(err: unknown): string {
  if (err instanceof SyntaxError) return "SyntaxError";
  if (err instanceof TypeError) return "TypeError";
  if (err instanceof RangeError) return "RangeError";
  return "Error";
}

function describe(err: VercelApiError, customApi: boolean): string {
  const { kind, status } = err;
  switch (kind) {
    case "http":
      if (status === 401 || status === 403) {
        if (customApi)
          return `The server rejected the token (HTTP ${status}). Check VERCEL_TOKEN for that server.`;
        return `Vercel rejected the token (HTTP ${status}). Run \`vercel login\` again or check VERCEL_TOKEN.`;
      }
      if (status === 429) return "Vercel rate-limited the request (HTTP 429). Try again later.";
      if (status !== undefined && status >= 500)
        return `Vercel had a server error (HTTP ${status}); try again later.`;
      return `Vercel answered HTTP ${status}.`;
    case "timeout":
      return "Vercel did not answer in time; try again later.";
    case "network":
      return "Could not reach Vercel (network error).";
    case "invalid-json":
      return "Vercel sent a response that is not JSON.";
    case "method":
    case "path":
      return `Internal error (${kind}).`;
    default: {
      const _exhaustive: never = kind;
      return _exhaustive;
    }
  }
}

// Vercel CLI client.ts _fetch: an id starting with team_ is a teamId; anything else we send as a slug.
const flagScope = (value: string): TeamScope =>
  value.startsWith("team_") ? { teamId: value } : { slug: value };
const teamName = (team: TeamScope) => ("teamId" in team ? team.teamId : team.slug);
const savedScope = (id: string | undefined): TeamScope | undefined =>
  id === undefined ? undefined : { teamId: id };

function parseFlags(argv: readonly string[]) {
  try {
    return parseArgs({
      args: [...argv],
      options: {
        demo: { type: "boolean" },
        json: { type: "boolean" },
        card: { type: "string" },
        redact: { type: "boolean" },
        help: { type: "boolean" },
        version: { type: "boolean" },
        api: { type: "string" },
        since: { type: "string" },
        until: { type: "string" },
        team: { type: "string" },
        // declared only to refuse it with a clear message
        token: { type: "string" },
      },
      strict: true,
      allowPositionals: false,
    }).values;
  } catch {
    return undefined;
  }
}

// Returns the exit code; all output goes through deps so tests capture it. No message ever includes the token.
export async function main(argv: readonly string[], deps: CliDeps): Promise<number> {
  const values = parseFlags(argv);
  if (values === undefined) {
    // parseArgs messages quote the offending argument, which could be a token typed in the wrong place.
    deps.stderr(`buildbill: unknown option or argument\n\n${USAGE}`);
    return 2;
  }

  if (values.help) {
    deps.stdout(USAGE);
    return 0;
  }
  if (values.version) {
    deps.stdout(`${deps.version}\n`);
    return 0;
  }
  if (values.token !== undefined) {
    deps.stderr(
      "buildbill: a token is never accepted as a flag (it would stay in your shell history). Set VERCEL_TOKEN or run `vercel login`.\n",
    );
    return 2;
  }
  if (values.demo) {
    if (
      [values.api, values.team, values.since, values.until].some((value) => value !== undefined)
    ) {
      deps.stderr("buildbill: --demo uses fixed sample data\n");
      return 2;
    }
    values.team = "acme";
    values.since = "2020-03-20";
    values.until = values.since;
  }
  if (values.api !== undefined) {
    const url = URL.canParse(values.api) ? new URL(values.api) : undefined;
    if (!url?.hostname || (url.protocol !== "http:" && url.protocol !== "https:")) {
      deps.stderr("buildbill: --api needs a full URL such as http://127.0.0.1:3000\n");
      return 2;
    }
  }

  if (values.team === "" || values.team !== values.team?.trim()) {
    deps.stderr(`buildbill: --team needs a team id (team_...) or slug\n\n${USAGE}`);
    return 2;
  }

  const nowMs = (deps.now ?? Date.now)();
  const window = resolveWindow({ since: values.since, until: values.until }, nowMs);
  if (window === undefined) {
    deps.stderr(
      `buildbill: --since and --until need a YYYY-MM-DD date on or after 2000-01-01, and --since must not be after --until\n\n${USAGE}`,
    );
    return 2;
  }

  let base: Omit<ClientOptions, "teamId" | "slug">;
  if (values.demo) {
    base = { token: "demo", fetch: demoFetch };
  } else {
    if (values.api !== undefined && !deps.auth.env.VERCEL_TOKEN?.trim()) {
      deps.stderr(
        "buildbill: --api needs VERCEL_TOKEN set for that server; your saved Vercel login is never sent to a custom API\n",
      );
      return 2;
    }
    const found = await discoverToken(deps.auth);
    if (found.kind === "none") {
      deps.stderr(`buildbill: no Vercel token found. ${found.hint}\n`);
      return 2;
    }
    const token = found.token.trim();
    if (token && values.team?.includes(token)) {
      deps.stderr("buildbill: --team contains your Vercel token. Use a team id or slug.\n");
      return 2;
    }
    if (found.expired) {
      deps.stderr("buildbill: your Vercel login has expired. Run `vercel login` again.\n");
      return 2;
    }

    base = {
      token: found.token,
      ...(values.api === undefined ? {} : { baseUrl: values.api }),
      ...deps.client,
    };
  }
  // Vercel CLI get-scope.ts order: the flag, the saved team, the northstar default team, else the personal account.
  let team: TeamScope | undefined =
    values.team === undefined ? savedScope(savedTeamId(deps.auth)) : flagScope(values.team);
  let reason: "--team" | "saved team" | "personal account" | "default team" =
    values.team === undefined ? "saved team" : "--team";
  try {
    // /v2/user is sent without a team, as in the CLI.
    if (team === undefined) {
      const { defaultTeamId } = await fetchUser(createClient(base));
      reason = defaultTeamId === undefined ? "personal account" : "default team";
      if (defaultTeamId !== undefined) team = { teamId: defaultTeamId };
    }
    const client = createClient({ ...base, ...team });
    const showProgress = deps.stderrIsTTY && !values.demo;
    if (showProgress) {
      const scope =
        team === undefined ? "unscoped" : values.redact ? "team" : `team ${clean(teamName(team))}`;
      deps.stderr(`buildbill: ${scope} (${reason}), ${formatWindow(window)}\n`);
    }
    let showingProgress = false;
    function endProgress() {
      if (showingProgress) deps.stderr("\n");
      showingProgress = false;
    }
    const list = await listDeployments({
      client,
      ...window,
      sleep: deps.client?.sleep ?? wait,
      onProgress(listed) {
        if (!showProgress) return;
        showingProgress = true;
        deps.stderr(`\rlisted ${formatInteger(listed)} deployments`);
      },
    }).finally(endProgress);
    const total = list.deployments.length;
    let skipTeamLookup = values.redact;
    const builds = await fetchBuilds({
      client,
      deployments: list.deployments,
      onRateLimit() {
        skipTeamLookup = true;
        endProgress();
        deps.stderr("buildbill: Vercel rate-limited this run. Coverage is partial.\n");
      },
      onProgress(completed) {
        if (!showProgress || total < 100 || (completed % 100 !== 0 && completed !== total)) return;
        showingProgress = true;
        deps.stderr(`\rfetched ${formatInteger(completed)} of ${formatInteger(total)} deployments`);
      },
    }).finally(endProgress);
    const fullReport = reportOf({
      version: deps.version,
      scope:
        team === undefined
          ? undefined
          : skipTeamLookup
            ? teamName(team)
            : await teamDisplayName(client, team),
      window,
      nowMs: values.demo ? window.untilMs : nowMs,
      unreadable: list.unreadable,
      builds,
    });
    if (list.unreadable && fullReport.fixes.some((fix) => fix.kind === "deploymentEnabled")) {
      fullReport.fixes = fullReport.fixes.filter((fix) => fix.kind !== "deploymentEnabled");
      deps.stderr(
        "buildbill: unreadable list entries may hide production branches. Skipping branch-disabling suggestions.\n",
      );
    }
    const report = values.redact ? redact(fullReport) : fullReport;
    deps.stdout(
      values.json
        ? `${JSON.stringify({ demo: values.demo ? demoLabel : undefined, ...toJson(report) }, null, 2)}\n`
        : (values.demo ? `${demoLabel}\n` : "") +
            renderReport(report, !values.demo && deps.color, values.redact),
    );
    if (values.card !== undefined) {
      let step: "render" | "write" = "render";
      try {
        const png = await renderCard(report, values.demo);
        step = "write";
        await writeFile(values.card, png);
      } catch (err) {
        deps.stderr(`buildbill: --card ${step} failed (${cardCause(err)})\n`);
        return 1;
      }
    }
    return 0;
  } catch (err) {
    if (err instanceof ReconciliationError) {
      deps.stderr(
        "buildbill: the breakdowns do not add up to the total, so nothing is printed (a bug in buildbill).\n",
      );
      return 1;
    }
    if (err instanceof DeploymentListError) {
      deps.stderr(
        "buildbill: Vercel's deployment list had an unexpected shape; try again later.\n",
      );
      return 1;
    }
    if (
      team !== undefined &&
      err instanceof VercelApiError &&
      err.kind === "http" &&
      (err.status === 403 || err.status === 404)
    ) {
      const selected =
        values.team !== undefined
          ? "the team given with --team"
          : values.redact
            ? "the selected team"
            : `team ${clean(teamName(team))}`;
      deps.stderr(
        `buildbill: ${selected} is not accessible (HTTP ${err.status}). Check the team and that your token can read it.\n`,
      );
      return 1;
    }
    // Only the error class name, as a stack or message of an unknown error is not known to be token-free.
    deps.stderr(
      `buildbill: ${err instanceof VercelApiError ? describe(err, values.api !== undefined) : `unexpected error (${errorName(err)})`}\n`,
    );
    return 1;
  }
}
