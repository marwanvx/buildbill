import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { HttpResponse, http } from "msw";
import { afterEach, describe, expect, test } from "vitest";
import pkg from "../package.json" with { type: "json" };
import { NO_TOKEN_HINT } from "../src/vercel/auth.ts";
import { DEFAULT_API, fixtureHandlers } from "./fixture-api.ts";
import {
  API,
  detailByUid,
  fixtureBody,
  fixtureDeployment,
  isRecord,
  listEmpty,
  listOf,
  listPage,
  run,
  tempMachine,
  useMockApi,
  whoamiOk,
} from "./harness.ts";

const api = useMockApi();
const machines: ReturnType<typeof tempMachine>[] = [];
afterEach(() => {
  for (const m of machines.splice(0)) m.cleanup();
});
function machine(env: Record<string, string> = {}) {
  const m = tempMachine(env);
  machines.push(m);
  return m;
}

test("--version of the real entry prints the package version", async () => {
  const { stdout } = await promisify(execFile)(process.execPath, ["src/cli/index.ts", "--version"]);
  expect(stdout.trim()).toBe(pkg.version);
});

test("--version and --help exit 0 without a token", async () => {
  const m = machine();
  expect(await run(["--version"], m.auth)).toMatchObject({
    code: 0,
    stdout: "1.2.3\n",
    stderr: "",
  });
  const help = await run(["--help"], m.auth);
  expect(help).toMatchObject({ code: 0, stderr: "" });
  expect(help.stdout).toMatchInlineSnapshot(`
    "Usage: buildbill [options]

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
    "
  `);
});

describe("no token", () => {
  test("exits 2 with the hint and makes no request", async () => {
    const r = await run([], machine().auth);
    expect(r).toMatchObject({ code: 2, stdout: "" });
    expect(r.stderr).toContain(NO_TOKEN_HINT);
    expect(api.seen()).toEqual([]);
  });

  test("an expired auth.json token exits 2 and says to log in again", async () => {
    const m = machine();
    m.writeAuthJson({ token: "old-token", expiresAt: 1 });
    const r = await run([], m.auth);
    expect(r).toMatchObject({ code: 2, stdout: "" });
    expect(r.stderr).toContain("vercel login");
    expect(api.seen()).toEqual([]);
  });
});

describe("with a token", () => {
  test("--api sends only VERCEL_TOKEN even with a saved login", async () => {
    api.use(whoamiOk, listEmpty);
    const now = Date.UTC(2020, 3, 1, 12);
    const m = machine({ VERCEL_TOKEN: "env-token" });
    m.writeAuthJson({ token: "saved-token" });
    const r = await run(["--api", API], m.auth, undefined, () => now);
    expect(r).toMatchObject({ code: 0, stderr: "" });
    expect(r.stdout).toMatchInlineSnapshot(`
      "buildbill 1.2.3 (beta): your personal account, 2020-03-03 to 2020-04-01 (Pacific Time)
      No deployments found.
      "
    `);
    expect(api.seen()).toEqual([
      { method: "GET", url: `${API}/v2/user`, authorization: "Bearer env-token" },
      {
        method: "GET",
        url: `${API}/v7/deployments?limit=100&since=${Date.UTC(2020, 2, 3, 8) - 1}&until=${now + 1}`,
        authorization: "Bearer env-token",
      },
    ]);
  });

  test("the token the Vercel CLI stored in auth.json reaches the mock API", async () => {
    const handlers = fixtureHandlers(DEFAULT_API);
    api.use(handlers.whoamiOk, handlers.listEmpty);
    const m = machine();
    m.writeAuthJson({ token: "file-token" });
    const r = await run([], m.auth);
    expect(r.code).toBe(0);
    expect(api.seen().map((s) => s.authorization)).toEqual([
      "Bearer file-token",
      "Bearer file-token",
    ]);
  });
});

describe("team scope", () => {
  const list = (s: ReturnType<typeof api.seen>) =>
    s.filter((r) => r.url.includes("/v7/deployments"));
  const example = fixtureBody("team/example");
  if (!isRecord(example)) throw new Error("expected a team fixture");
  const teamOk = http.get(`${API}/v2/teams/team_example`, () => HttpResponse.json(example));
  const query = (url: string) => Object.fromEntries(new URL(url).searchParams);

  test("--team with a slug sends slug and no teamId, and skips /v2/user", async () => {
    api.use(listEmpty);
    const r = await run(["--api", API, "--team", "acme"], machine({ VERCEL_TOKEN: "t" }).auth);
    expect(r).toMatchObject({ code: 0, stderr: "" });
    expect(r.stdout).toContain("(beta): team acme, ");
    expect(r.stdout).toContain("No deployments found.");
    expect(api.seen().map((s) => new URL(s.url).pathname)).toEqual(["/v7/deployments"]);
    expect(query(api.seen()[0]?.url ?? "")).toMatchObject({ slug: "acme" });
    expect(api.seen()[0]?.url).not.toContain("teamId");
  });

  test("--team team_... sends teamId and no slug, and wins over the saved team", async () => {
    api.use(teamOk, listEmpty);
    const m = machine({ VERCEL_TOKEN: "mock-token" });
    m.writeConfigJson({ currentTeam: "team_saved" });
    const r = await run(["--api", API, "--team", "team_example"], m.auth);
    expect(r.stdout).toContain("(beta): team example-team, ");
    expect(list(api.seen()).map((s) => query(s.url))).toMatchObject([{ teamId: "team_example" }]);
    expect(api.seen().every((s) => !new URL(s.url).searchParams.has("slug"))).toBe(true);
  });

  test("--redact skips the team display lookup", async () => {
    api.use(teamOk, listEmpty);
    const r = await run(
      ["--api", API, "--team", "team_example", "--redact", "--json"],
      machine({ VERCEL_TOKEN: "mock-token" }).auth,
    );
    expect(r.code).toBe(0);
    expect(JSON.parse(r.stdout).scope).toBe("team");
    expect(api.seen().map((s) => new URL(s.url).pathname)).toEqual(["/v7/deployments"]);
  });

  test("Saved team: display the slug and keep currentTeam as the request scope", async () => {
    api.use(
      http.get(`${API}/v2/teams/team_123`, () =>
        HttpResponse.json({ ...example, id: "team_123", slug: "acme" }),
      ),
      listEmpty,
    );
    const m = machine({ VERCEL_TOKEN: "t" });
    m.writeConfigJson({ currentTeam: "team_123" });
    const r = await run(["--api", API], m.auth, undefined, undefined, false, true);
    expect(r.code).toBe(0);
    expect(r.stderr).toContain("buildbill: team team_123 (saved team), ");
    expect(r.stdout).toContain("(beta): team acme, ");
    expect(list(api.seen()).map((s) => query(s.url).teamId)).toEqual(["team_123"]);
    expect(api.seen().map((s) => s.url)).toContain(`${API}/v2/teams/team_123?teamId=team_123`);
  });

  test.each([undefined, null, 42, "", "   ", "bad\nslug"])(
    "an unusable slug (%j) falls back to the ID",
    async (slug) => {
      api.use(
        http.get(`${API}/v2/teams/team_example`, () => HttpResponse.json({ ...example, slug })),
        listEmpty,
      );
      const r = await run(
        ["--api", API, "--team", "team_example"],
        machine({ VERCEL_TOKEN: "mock-token" }).auth,
      );
      expect(r).toMatchObject({ code: 0, stderr: "" });
      expect(r.stdout).toContain("(beta): team team_example, ");
    },
  );

  test("Team lookup fails: HTTP 500 after retries leaves a successful report scoped by ID", async () => {
    api.use(
      http.get(`${API}/v2/teams/team_123`, () => new HttpResponse(null, { status: 500 })),
      listEmpty,
    );
    const m = machine({ VERCEL_TOKEN: "t" });
    m.writeConfigJson({ currentTeam: "team_123" });
    const r = await run(["--api", API], m.auth);
    expect(r).toMatchObject({ code: 0, stderr: "" });
    expect(r.stdout).toContain("(beta): team team_123, ");
    expect(r.stdout).toContain("No deployments found.");
    expect(api.seen().filter((s) => s.url.includes("/v2/teams/"))).toHaveLength(4);
  });

  test("with neither, user.defaultTeamId from /v2/user (sent without a team) scopes the list", async () => {
    const whoami = fixtureBody("user/whoami");
    if (!isRecord(whoami) || !isRecord(whoami.user)) throw new Error("expected a user fixture");
    const userWithTeam = { ...whoami.user, defaultTeamId: "team_example" };
    api.use(
      http.get(`${API}/v2/user`, () => HttpResponse.json({ user: userWithTeam })),
      teamOk,
      listEmpty,
    );
    const r = await run(
      ["--api", API],
      machine({ VERCEL_TOKEN: "t" }).auth,
      undefined,
      undefined,
      false,
      true,
    );
    expect(r.stderr).toContain("buildbill: team team_example (default team), ");
    expect(r.stdout).toContain("(beta): team example-team, ");
    const [user, ...rest] = api.seen();
    expect(user?.url).toBe(`${API}/v2/user`);
    expect(rest.map((s) => query(s.url).teamId)).toEqual(["team_example", "team_example"]);
  });

  test("a null defaultTeamId and no saved team is the personal account: no team parameter", async () => {
    api.use(whoamiOk, listEmpty);
    const r = await run(
      ["--api", API],
      machine({ VERCEL_TOKEN: "t" }).auth,
      undefined,
      undefined,
      false,
      true,
    );
    expect(r.stderr).toContain("buildbill: unscoped (personal account), ");
    expect(r.stdout).toContain("(beta): your personal account, ");
    for (const s of api.seen()) expect(new URL(s.url).search).not.toMatch(/teamId|slug/);
  });

  test("a config.json without a usable currentTeam falls through to the user call", async () => {
    api.use(whoamiOk, listEmpty);
    const m = machine({ VERCEL_TOKEN: "t" });
    m.writeConfigJson({ currentTeam: 5 });
    const r = await run(["--api", API], m.auth);
    expect(r.stdout).toContain("your personal account");
  });

  test.each([403, 404])(
    "Team not accessible: HTTP %i gives the status and never echoes --team (it could be a pasted token)",
    async (status) => {
      api.use(http.get(`${API}/v7/deployments`, () => new HttpResponse(null, { status })));
      const r = await run(
        ["--api", API, "--team", "acme"],
        machine({ VERCEL_TOKEN: "secret-tok" }).auth,
      );
      expect(r).toMatchObject({ code: 1, stdout: "" });
      expect(r.stderr).toContain("the team given with --team");
      expect(r.stderr).not.toContain("acme");
      expect(r.stderr).toContain(`HTTP ${status}`);
      expect(r.stderr).not.toContain("secret-tok");
    },
  );

  test("sanitizes an inaccessible defaultTeamId on stderr", async () => {
    const whoami = fixtureBody("user/whoami");
    if (!isRecord(whoami) || !isRecord(whoami.user)) throw new Error("expected a user fixture");
    const user = { ...whoami.user, defaultTeamId: "team_a\n\u001b[31m" };
    api.use(
      http.get(`${API}/v2/user`, () => HttpResponse.json({ user })),
      http.get(`${API}/v7/deployments`, () => new HttpResponse(null, { status: 403 })),
    );
    const r = await run(["--api", API], machine({ VERCEL_TOKEN: "t" }).auth);
    expect(r).toMatchObject({ code: 1, stdout: "" });
    expect(r.stderr).toContain("team team_a??[31m is not accessible (HTTP 403)");
  });

  test("an empty --team exits 2 and makes no request", async () => {
    const r = await run(["--api", API, "--team", ""], machine({ VERCEL_TOKEN: "t" }).auth);
    expect(r).toMatchObject({ code: 2, stdout: "" });
    expect(api.seen()).toEqual([]);
  });
});

describe("billing window", () => {
  test("--since and --until are Pacific days, both inclusive, and filter by createdAt", async () => {
    // before-window holds a deployment on 2020-03-20 and one in February 2020, which is not counted
    api.use(whoamiOk, listPage("list/before-window"), detailByUid);
    const r = await run(
      ["--api", API, "--since", "2020-03-20", "--until", "2020-03-20"],
      machine({ VERCEL_TOKEN: "t" }).auth,
    );
    expect(r).toMatchObject({ code: 0, stderr: "" });
    expect(r.stdout).toBe(
      "buildbill 1.2.3 (beta): your personal account, 2020-03-20 to 2020-03-20 (Pacific Time)\nNew Pro teams keep 30 days of deployments by default, so older builds may be missing.\n1 deployment; 1 without billing data.\nNo billing data was available for these builds, so there is no total or breakdown.\n",
    );
    expect(api.seen().map((s) => s.url)).toEqual([
      `${API}/v2/user`,
      `${API}/v7/deployments?limit=100&since=${Date.UTC(2020, 2, 20, 7) - 1}&until=${Date.UTC(2020, 2, 21, 7)}`,
      `${API}/v13/deployments/dpl_partial-duration`,
    ]);
  });

  test("a list page that fails exits 1 with the status", async () => {
    api.use(
      whoamiOk,
      http.get(`${API}/v7/deployments`, () => new HttpResponse(null, { status: 403 })),
    );
    const r = await run(["--api", API], machine({ VERCEL_TOKEN: "t" }).auth);
    expect(r).toMatchObject({ code: 1, stdout: "" });
    expect(r.stderr).toContain("HTTP 403");
  });

  test.each([
    ["--since is not a date", ["--since", "yesterday"]],
    ["--until is not a date", ["--until", "2020-3-1"]],
    ["--since is before 2000", ["--since", "0026-11-01"]],
    ["--until is before 2000", ["--until", "1999-12-31"]],
    ["--since has an invalid month", ["--since", "2026-13-01"]],
    ["--since is a day that does not exist", ["--since", "2020-02-30"]],
    ["--since is after --until", ["--since", "2020-03-02", "--until", "2020-03-01"]],
    ["--since is after the default until (now)", ["--since", "2999-01-01"]],
  ])("Invalid window: %s exits 2 with usage and makes no request", async (_name, argv) => {
    const r = await run(["--api", API, ...argv], machine({ VERCEL_TOKEN: "t" }).auth);
    expect(r).toMatchObject({ code: 2, stdout: "" });
    expect(r.stderr).toContain("Usage: buildbill");
    expect(api.seen()).toEqual([]);
  });
});

describe("refused input exits 2 with usage and no stack trace", () => {
  test.each([
    ["an unknown flag", ["--bogus"]],
    ["a positional argument", ["extra"]],
    ["--api without a value", ["--api"]],
  ])("%s", async (_name, argv) => {
    const r = await run(argv, machine({ VERCEL_TOKEN: "t" }).auth);
    expect(r).toMatchObject({ code: 2, stdout: "" });
    expect(r.stderr).toContain("Usage: buildbill");
    expect(r.stderr).not.toContain("    at ");
  });

  test("--token is refused and its value is not echoed", async () => {
    const r = await run(["--token", "s3cret-value"], machine({ VERCEL_TOKEN: "t" }).auth);
    expect(r).toMatchObject({ code: 2, stdout: "" });
    expect(r.stderr).toContain("VERCEL_TOKEN");
    expect(r.stderr).not.toContain("s3cret-value");
    expect(api.seen()).toEqual([]);
  });

  test.each(["not a url", "localhost:3000", "ftp://example.org", "https://"])(
    "--api rejects %s",
    async (url) => {
      const r = await run(["--api", url], machine({ VERCEL_TOKEN: "t" }).auth);
      expect(r).toMatchObject({
        code: 2,
        stdout: "",
        stderr: "buildbill: --api needs a full URL such as http://127.0.0.1:3000\n",
      });
    },
  );
});

describe("billing fields and coverage", () => {
  const now = Date.UTC(2020, 3, 1, 12);
  const go = (extra: string[] = []) =>
    run(
      ["--api", API, "--team", "acme", ...extra],
      machine({ VERCEL_TOKEN: "t" }).auth,
      undefined,
      () => now,
    );
  const coverage = (stdout: string) => stdout.split("\n")[1];

  test("Fixes follows the total and precedes breakdowns for a billed Dependabot preview", async () => {
    const page = JSON.stringify(fixtureBody("list/attribution")).replace(
      "cursoragent",
      "dependabot[bot]",
    );
    api.use(
      http.get(`${API}/v7/deployments`, () => new HttpResponse(page)),
      detailByUid,
    );
    const { stdout } = await go();
    expect(stdout).toContain("dependabot[bot]");
    expect(stdout).toMatch(
      /Total: [^\n]+\nPeak day: 2020-03-20, 20\.0 CPU minutes\n\nFixes:\n[\s\S]*\n\nBy branch:/,
    );
    expect(
      stdout.slice(stdout.indexOf("Fixes:"), stdout.indexOf("\n\nBy branch:")),
    ).toMatchInlineSnapshot(`
      "Fixes:
        Add to vercel.json, or combine with your existing ignoreCommand: {"ignoreCommand":"[ \\"$VERCEL_ENV\\" = \\"preview\\" ] && { [ \\"$VERCEL_GIT_COMMIT_AUTHOR_LOGIN\\" = 'dependabot[bot]' ]; }"} — addresses 1 build, 8.0 CPU minutes, $0.03
        Fixes may overlap. buildbill changes nothing."
    `);
  });

  test("piped output strips escape characters from the team scope", async () => {
    api.use(listOf(["git-github-production"], now), detailByUid);
    const { stdout } = await go(["--team", "acme\x1b[31m"]);
    expect(stdout).toContain("team acme");
    expect(stdout).not.toContain("\x1b");
  });

  test("Fixes prints none for a fixed production build", async () => {
    api.use(listOf(["git-github-production"], now), detailByUid);
    expect((await go()).stdout).toContain("\nFixes:\n  none\n");
  });

  test.each([
    { output: "piped", tty: false, noColor: undefined, color: false },
    { output: "TTY with NO_COLOR", tty: true, noColor: "1", color: false },
    { output: "TTY with empty NO_COLOR", tty: true, noColor: "", color: false },
    { output: "TTY", tty: true, noColor: undefined, color: true },
  ])("$output has color=$color", async ({ tty, noColor, color }) => {
    api.use(listOf(["git-github-production"], now), detailByUid);
    const env = noColor === undefined ? {} : { NO_COLOR: noColor };
    const { stdout } = await run(
      ["--api", API, "--team", "acme"],
      machine({ VERCEL_TOKEN: "t", ...env }).auth,
      undefined,
      () => now,
      tty,
    );
    expect(stdout).toContain("By branch:");
    expect(stdout.includes("\x1b")).toBe(color);
  });

  test("Billing data present: cpuTimeForBilling 720,000 counts, and the detail is read by its uid with the team scope", async () => {
    api.use(listOf(["elastic-12-cores"], now), detailByUid);
    const r = await go();
    expect(r).toMatchObject({ code: 0, stderr: "" });
    expect(coverage(r.stdout)).toBe("1 deployment; 1 had billing data.");
    expect(api.seen().at(-1)?.url).toBe(`${API}/v13/deployments/dpl_elastic-12-cores?slug=acme`);
  });

  test.each(["1", "600"])("HTTP 429 with Retry-After %s", async (delay) => {
    api.use(
      http.get(
        `${API}/v7/deployments`,
        () => new HttpResponse(null, { status: 429, headers: { "Retry-After": delay } }),
      ),
    );
    const r = await run(["--api", API, "--team", "acme"], machine({ VERCEL_TOKEN: "t" }).auth, {
      sleep: async () => {},
    });
    expect(r.code).toBe(1);
    expect(r.stderr).toBe(
      "buildbill: Vercel rate-limited the request (HTTP 429). Try again later.\n",
    );
  });

  test("a revoked token during detail fetching fails the run", async () => {
    api.use(
      listOf(["elastic-12-cores"], now),
      http.get(`${API}/v13/deployments/:uid`, () => new HttpResponse(null, { status: 401 })),
    );
    const r = await go();
    expect(r).toMatchObject({ code: 1, stdout: "" });
    expect(r.stderr).toBe(
      "buildbill: The server rejected the token (HTTP 401). Check VERCEL_TOKEN for that server.\n",
    );
  });

  test("Billing data missing: seconds only is unavailable and the run exits 0", async () => {
    api.use(listOf(["seconds-no-billing"], now), detailByUid);
    const r = await go();
    expect(r.code).toBe(0);
    expect(coverage(r.stdout)).toBe("1 deployment; 1 without billing data.");
  });

  test("coverage separates missing CPU from a detail failure after retries", async () => {
    api.use(
      listOf(["elastic-12-cores", "seconds-no-billing", "refreshed-4-cores"], now),
      http.get(
        `${API}/v13/deployments/dpl_refreshed-4-cores`,
        () => new HttpResponse(null, { status: 500 }),
      ),
      detailByUid,
    );
    const r = await go();
    expect(r.code).toBe(0);
    expect(coverage(r.stdout)).toBe(
      "3 deployments; 1 had billing data, 1 without billing data, 1 failed to load.",
    );
    expect(api.seen().filter((s) => s.url.includes("dpl_refreshed-4-cores"))).toHaveLength(4);
  });

  test("repeated exhausted 429s stop detail requests and warn once about partial coverage", async () => {
    let attempts = 0;
    api.use(
      http.get(`${API}/v2/teams/team_example`, () =>
        HttpResponse.json(fixtureBody("team/example")),
      ),
      listOf(
        Array.from({ length: 20 }, (_, i) => `limited-${i}`),
        now,
      ),
      http.get(`${API}/v13/deployments/:uid`, () => {
        attempts++;
        return new HttpResponse(null, { status: 429, headers: { "Retry-After": "60" } });
      }),
    );
    const r = await run(
      ["--api", API, "--team", "team_example"],
      machine({ VERCEL_TOKEN: "mock-token" }).auth,
      undefined,
      () => now,
    );
    expect(api.seen().some((s) => s.url.includes("/v2/teams/"))).toBe(false);
    expect(r.stdout).toContain("(beta): team team_example, ");
    expect(attempts).toBeLessThanOrEqual(6 * 4);
    expect(attempts).toBeGreaterThanOrEqual(3 * 4);
    expect(r.code).toBe(0);
    expect(coverage(r.stdout)).toBe("20 deployments; 20 failed to load.");
    expect(r.stderr).toBe("buildbill: Vercel rate-limited this run. Coverage is partial.\n");
  });

  test("non-object and invalid JSON details fail to load", async () => {
    api.use(
      listOf(["elastic-12-cores", "refreshed-4-cores"], now),
      http.get(`${API}/v13/deployments/dpl_elastic-12-cores`, () => HttpResponse.json([1])),
      http.get(`${API}/v13/deployments/dpl_refreshed-4-cores`, () => new HttpResponse("<html>")),
    );
    const r = await go();
    expect(r.code).toBe(0);
    expect(coverage(r.stdout)).toBe("2 deployments; 2 failed to load.");
  });

  test("Mixed coverage: 3 deployments, one without billing data", async () => {
    api.use(
      listOf(["elastic-12-cores", "seconds-no-billing", "server-cpu-value-only"], now),
      detailByUid,
    );
    const r = await go();
    expect(r).toMatchObject({ code: 0, stderr: "" });
    expect(r.stdout).toMatchInlineSnapshot(`
      "buildbill 1.2.3 (beta): team acme, 2020-03-03 to 2020-04-01 (Pacific Time)
      3 deployments; 2 had billing data, 1 without billing data.
      Total: 14.0 CPU minutes, $0.05 (estimate), 2 of 3 builds had billing data.
      Peak day: 2020-04-01, 14.0 CPU minutes

      Fixes:
        none

      By branch:
        unavailable  14.0 CPU minutes, $0.05, 2 builds
        Total        14.0 CPU minutes, $0.05, 2 builds

      By author:
        acme   14.0 CPU minutes, $0.05, 2 builds
        Total  14.0 CPU minutes, $0.05, 2 builds

      By actor:
        unknown  14.0 CPU minutes, $0.05, 2 builds
        Total    14.0 CPU minutes, $0.05, 2 builds

      By project:
        acme-web  14.0 CPU minutes, $0.05, 2 builds
        Total     14.0 CPU minutes, $0.05, 2 builds

      By target:
        production  14.0 CPU minutes, $0.05, 2 builds
        Total       14.0 CPU minutes, $0.05, 2 builds

      By machine:
        enhanced, 12 vCPU  12.0 CPU minutes, $0.04, 1 build
        unavailable        2.0 CPU minutes, $0.01, 1 build
        Total              14.0 CPU minutes, $0.05, 2 builds

      Waste signals:
        Failed or canceled builds: 0 builds, 0.0 CPU minutes, $0.00
        Superseded preview builds: 0 builds, 0.0 CPU minutes, $0.00 (excludes replacements after --until)

      Machine switches:
        none

      Costs are estimates at $0.0035 per CPU minute, before included usage or credits.
      "
    `);
  });

  // Window total: the golden build alone is 720,000 CPU ms.
  test("Golden cost: 12.0 CPU minutes, $0.04, and the price named", async () => {
    api.use(listOf(["elastic-12-cores"], now), detailByUid);
    const r = await go();
    expect(r).toMatchObject({ code: 0, stderr: "" });
    expect(r.stdout).toContain(
      "Total: 12.0 CPU minutes, $0.04 (estimate), 1 of 1 build had billing data.",
    );
    expect(r.stdout).toContain(
      "Costs are estimates at $0.0035 per CPU minute, before included usage or credits.",
    );
  });

  test("Nothing billed: the coverage line, a no-data sentence, no total and no breakdown", async () => {
    api.use(listOf(["seconds-no-billing", "partial-duration"], now), detailByUid);
    const r = await go();
    expect(r).toMatchObject({ code: 0, stderr: "" });
    expect(r.stdout).toMatchInlineSnapshot(`
      "buildbill 1.2.3 (beta): team acme, 2020-03-03 to 2020-04-01 (Pacific Time)
      2 deployments; 2 without billing data.
      No billing data was available for these builds, so there is no total or breakdown.
      "
    `);
  });

  test("Attribution: six breakdowns with totals, the waste signals and no machine switch", async () => {
    api.use(listPage("list/attribution"), detailByUid);
    const r = await go();
    expect(r).toMatchObject({ code: 0, stderr: "" });
    expect(r.stdout).toMatchInlineSnapshot(`
      "buildbill 1.2.3 (beta): team acme, 2020-03-03 to 2020-04-01 (Pacific Time)
      4 deployments; 2 had billing data, 2 without billing data.
      Total: 20.0 CPU minutes, $0.07 (estimate), 2 of 4 builds had billing data.
      Peak day: 2020-03-20, 20.0 CPU minutes

      Fixes:
        Add to vercel.json, or combine with your existing ignoreCommand: {"ignoreCommand":"[ \\"$VERCEL_ENV\\" = \\"preview\\" ] && { [ \\"$VERCEL_GIT_COMMIT_AUTHOR_LOGIN\\" = 'cursoragent' ]; }"} — addresses 1 build, 8.0 CPU minutes, $0.03
        Fixes may overlap. buildbill changes nothing.

      By branch:
        acme-web/main                    12.0 CPU minutes, $0.04, 1 build
        acme-web/cursor/fix-header-1a2b  8.0 CPU minutes, $0.03, 1 build
        Total                            20.0 CPU minutes, $0.07, 2 builds

      By author:
        acme-dev     12.0 CPU minutes, $0.04, 1 build
        cursoragent  8.0 CPU minutes, $0.03, 1 build
        Total        20.0 CPU minutes, $0.07, 2 builds

      By actor:
        human         12.0 CPU minutes, $0.04, 1 build
        coding agent  8.0 CPU minutes, $0.03, 1 build
        Total         20.0 CPU minutes, $0.07, 2 builds

      By project:
        acme-web  20.0 CPU minutes, $0.07, 2 builds
        Total     20.0 CPU minutes, $0.07, 2 builds

      By target:
        production  12.0 CPU minutes, $0.04, 1 build
        preview     8.0 CPU minutes, $0.03, 1 build
        Total       20.0 CPU minutes, $0.07, 2 builds

      By machine:
        standard, 4 vCPU  12.0 CPU minutes, $0.04, 1 build
        enhanced, 8 vCPU  8.0 CPU minutes, $0.03, 1 build
        Total             20.0 CPU minutes, $0.07, 2 builds

      Waste signals:
        Failed or canceled builds: 0 builds, 0.0 CPU minutes, $0.00
        Superseded preview builds: 0 builds, 0.0 CPU minutes, $0.00 (excludes replacements after --until)

      Machine switches:
        acme-web, 2020-03-20: enhanced, 8 vCPU to standard, 4 vCPU

      Costs are estimates at $0.0035 per CPU minute, before included usage or credits.
      "
    `);
  });

  test("Elastic move: a machine switch selected by Vercel is printed with its date", async () => {
    api.use(listOf(["elastic-12-cores", "refreshed-4-cores"], now), detailByUid);
    const r = await go();
    expect(r.stdout).toMatchInlineSnapshot(`
      "buildbill 1.2.3 (beta): team acme, 2020-03-03 to 2020-04-01 (Pacific Time)
      2 deployments; 2 had billing data.
      Total: 16.0 CPU minutes, $0.06 (estimate), 2 of 2 builds had billing data.
      Peak day: 2020-04-01, 16.0 CPU minutes

      Fixes:
        Project "acme-web" (project settings): {"resourceConfig":{"buildMachineSelection":"fixed","buildMachineType":"standard"}} — addresses 1 build, 12.0 CPU minutes, $0.04
        Fixes may overlap. buildbill changes nothing.

      By branch:
        unavailable  16.0 CPU minutes, $0.06, 2 builds
        Total        16.0 CPU minutes, $0.06, 2 builds

      By author:
        acme   16.0 CPU minutes, $0.06, 2 builds
        Total  16.0 CPU minutes, $0.06, 2 builds

      By actor:
        unknown  16.0 CPU minutes, $0.06, 2 builds
        Total    16.0 CPU minutes, $0.06, 2 builds

      By project:
        acme-web  16.0 CPU minutes, $0.06, 2 builds
        Total     16.0 CPU minutes, $0.06, 2 builds

      By target:
        production  16.0 CPU minutes, $0.06, 2 builds
        Total       16.0 CPU minutes, $0.06, 2 builds

      By machine:
        enhanced, 12 vCPU  12.0 CPU minutes, $0.04, 1 build
        standard, 4 vCPU   4.0 CPU minutes, $0.01, 1 build
        Total              16.0 CPU minutes, $0.06, 2 builds

      Waste signals:
        Failed or canceled builds: 0 builds, 0.0 CPU minutes, $0.00
        Superseded preview builds: 0 builds, 0.0 CPU minutes, $0.00 (excludes replacements after --until)

      Machine switches:
        acme-web, 2020-04-01: standard, 4 vCPU to enhanced, 12 vCPU (selected by Vercel)

      Costs are estimates at $0.0035 per CPU minute, before included usage or credits.
      "
    `);
  });

  test("Empty window: says so without repeating the scope and window of the header, and exits 0", async () => {
    api.use(listEmpty);
    const r = await go();
    expect(r).toMatchObject({ code: 0, stderr: "" });
    expect(r.stdout).toBe(
      "buildbill 1.2.3 (beta): team acme, 2020-03-03 to 2020-04-01 (Pacific Time)\nNo deployments found.\n",
    );
  });

  test("an unreadable production UID prevents disabling main", async () => {
    const production = {
      ...fixtureDeployment("", now),
      gitSource: { type: "github", ref: "main" },
    };
    const preview = { ...production, uid: "dpl_git-github-production", target: null };
    api.use(
      http.get(`${API}/v7/deployments`, () =>
        HttpResponse.json({ deployments: [production, preview] }),
      ),
      detailByUid,
    );
    for (const flags of [[], ["--json"]]) {
      const { code, stdout, stderr } = await go(flags);
      expect(code).toBe(0);
      expect(stdout).toContain("acme-web/main");
      expect(stdout).not.toContain("deploymentEnabled");
      expect(stderr).toMatch(/unreadable.*production.*branch/i);
    }
  });

  test("unreadable list entries are reported next to the counts, not counted as deployments", async () => {
    api.use(
      http.get(`${API}/v7/deployments`, () =>
        HttpResponse.json({
          deployments: [null, { uid: "dpl_elastic-12-cores", createdAt: now }, {}],
        }),
      ),
      detailByUid,
    );
    expect(coverage((await go()).stdout)).toBe(
      "1 deployment; 1 had billing data, 2 list entries unreadable.",
    );
  });

  test("a uid that could change the detail path is an unreadable entry, with no detail request", async () => {
    api.use(
      http.get(`${API}/v7/deployments`, () =>
        HttpResponse.json({
          deployments: ["..", ".", "a/b", "a?b", "a b", ""].map((uid) => ({ uid, createdAt: now })),
        }),
      ),
    );
    const r = await go();
    expect(r).toMatchObject({ code: 0, stderr: "" });
    expect(coverage(r.stdout)).toBe("No deployments found, 6 list entries unreadable.");
    expect(api.seen().map((s) => new URL(s.url).pathname)).toEqual(["/v7/deployments"]);
  });

  test("redacted listing updates the count after each page on interactive stderr", async () => {
    let page = 0;
    api.use(
      http.get(`${API}/v7/deployments`, () =>
        HttpResponse.json(fixtureBody(`list/page-${++page}`)),
      ),
      detailByUid,
    );
    const r = await run(
      ["--api", API, "--team", "private-slug", "--redact", "--json"],
      machine({ VERCEL_TOKEN: "mock-token" }).auth,
      undefined,
      () => now,
      false,
      true,
    );
    expect(JSON.parse(r.stdout)).toMatchObject({ scope: "team" });
    expect(r.stderr).toBe(
      "buildbill: team (--team), 2020-03-03 to 2020-04-01 (Pacific Time)\n" +
        "\rlisted 2 deployments\rlisted 3 deployments\rlisted 4 deployments\n",
    );
  });

  // Fixture-derived: each listed deployment is the page-1 fixture with only uid and createdAt changed.
  test.each([true, false])("detail progress with stderr TTY %s", async (tty) => {
    api.use(
      listOf(
        Array.from({ length: 205 }, (_, i) => `n${i}`),
        now,
      ),
      http.get(`${API}/v13/deployments/:uid`, () =>
        HttpResponse.json(fixtureBody("inspect/elastic-12-cores")),
      ),
    );
    const r = await run(
      ["--api", API, "--team", "acme", "--json"],
      machine({ VERCEL_TOKEN: "t" }).auth,
      undefined,
      () => now,
      !tty,
      tty,
    );
    expect(r.code).toBe(0);
    expect(r.stdout).not.toContain("fetched");
    expect(r.stderr).toBe(
      tty
        ? "buildbill: team acme (--team), 2020-03-03 to 2020-04-01 (Pacific Time)\n\rlisted 205 deployments\n" +
            "\rfetched 100 of 205 deployments\rfetched 200 of 205 deployments\rfetched 205 of 205 deployments\n"
        : "",
    );
  });

  test("1,000 deployments: at most 4 detail requests in flight (and 4 are reached), no real sleeping, numbers with thousands separators", {
    timeout: 30_000,
  }, async () => {
    const all = Array.from({ length: 1000 }, (_, i) => fixtureDeployment(`dpl_n${i}`, now - 1 - i));
    let inFlight = 0;
    let max = 0;
    api.use(
      http.get(`${API}/v7/deployments`, ({ request }) => {
        const until = Number(new URL(request.url).searchParams.get("until"));
        const rest = all.filter((d) => d.createdAt < until);
        const page = rest.slice(0, 100);
        return HttpResponse.json({
          deployments: page,
          pagination: { next: rest.length > 100 ? page.at(-1)?.createdAt : null },
        });
      }),
      http.get(`${API}/v13/deployments/:uid`, async () => {
        max = Math.max(max, ++inFlight);
        await new Promise((r) => setTimeout(r, 1));
        inFlight--;
        return HttpResponse.json(fixtureBody("inspect/elastic-12-cores"));
      }),
    );
    const r = await go();
    expect(r.code).toBe(0);
    expect(coverage(r.stdout)).toBe("1,000 deployments; 1,000 had billing data.");
    expect(r.stdout).toContain(
      "Total: 12,000.0 CPU minutes, $42.00 (estimate), 1,000 of 1,000 builds had billing data.",
    );
    expect(max).toBe(4);
  });
});

test.each([0, 1])("retention warning at 30 days plus %i ms", async (extra) => {
  api.use(whoamiOk, listEmpty);
  const result = await run(
    ["--api", API, "--since", "2026-01-01"],
    machine({ VERCEL_TOKEN: "t" }).auth,
    undefined,
    () => Date.parse("2026-01-31T08:00Z") + extra,
  );
  expect(result.stdout.match(/older builds may be missing/g) ?? []).toHaveLength(extra);
});
