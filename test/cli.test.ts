import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { HttpResponse, http } from "msw";
import { afterEach, describe, expect, test } from "vitest";
import pkg from "../package.json" with { type: "json" };
import { NO_TOKEN_HINT } from "../src/vercel/auth.ts";
import { API, listEmpty, listPage, run, tempMachine, useMockApi, whoamiOk } from "./harness.ts";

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

    Shows where a Vercel team's Build CPU bill went (beta: this version only counts deployments).

    Options:
      --since <date>  First UTC day of the billing window, YYYY-MM-DD (default: 30 days before now)
      --until <date>  Last UTC day of the billing window, inclusive, YYYY-MM-DD (default: now)
      --api <url>     Vercel API base URL, for testing against a mock
      --version       Print the version
      --help          Print this help

    The token comes from VERCEL_TOKEN or from \`vercel login\`. It is never accepted as a flag.
    "
  `);
});

describe("no token", () => {
  test("exits 2 with the hint and makes no request", async () => {
    const r = await run(["--api", API], machine().auth);
    expect(r).toMatchObject({ code: 2, stdout: "" });
    expect(r.stderr).toContain(NO_TOKEN_HINT);
    expect(api.seen()).toEqual([]);
  });

  test("an expired auth.json token exits 2 and says to log in again", async () => {
    const m = machine();
    m.writeAuthJson({ token: "old-token", expiresAt: 1 });
    const r = await run(["--api", API], m.auth);
    expect(r).toMatchObject({ code: 2, stdout: "" });
    expect(r.stderr).toContain("vercel login");
    expect(api.seen()).toEqual([]);
  });
});

describe("with a token", () => {
  test("the token VERCEL_TOKEN holds reaches the mock API and the success line prints", async () => {
    api.use(whoamiOk, listEmpty);
    const now = Date.UTC(2020, 3, 1, 12);
    const r = await run(
      ["--api", API],
      machine({ VERCEL_TOKEN: "env-token" }).auth,
      undefined,
      () => now,
    );
    expect(r).toMatchObject({ code: 0, stderr: "" });
    expect(r.stdout).toMatchInlineSnapshot(`
      "buildbill 1.2.3 (beta): 0 deployments from 2020-03-02 to 2020-04-01 (UTC).
      "
    `);
    expect(api.seen()).toEqual([
      { method: "GET", url: `${API}/v2/user`, authorization: "Bearer env-token" },
      {
        method: "GET",
        url: `${API}/v7/deployments?limit=100&since=${now - 30 * 86_400_000}&until=${now}`,
        authorization: "Bearer env-token",
      },
    ]);
  });

  test("the token the Vercel CLI stored in auth.json reaches the mock API", async () => {
    api.use(whoamiOk, listEmpty);
    const m = machine();
    m.writeAuthJson({ token: "file-token" });
    const r = await run(["--api", API], m.auth);
    expect(r.code).toBe(0);
    expect(api.seen().map((s) => s.authorization)).toEqual([
      "Bearer file-token",
      "Bearer file-token",
    ]);
  });
});

describe("billing window", () => {
  test("--since and --until are UTC days, both inclusive, and filter by createdAt", async () => {
    // before-window holds a deployment on 2020-03-20 and one in February 2020, which is not counted
    api.use(whoamiOk, listPage("list/before-window"));
    const r = await run(
      ["--api", API, "--since", "2020-03-20", "--until", "2020-03-20"],
      machine({ VERCEL_TOKEN: "t" }).auth,
    );
    expect(r).toMatchObject({ code: 0, stderr: "" });
    expect(r.stdout).toBe(
      "buildbill 1.2.3 (beta): 1 deployments from 2020-03-20 to 2020-03-20 (UTC).\n",
    );
    expect(api.seen().map((s) => s.url)).toEqual([
      `${API}/v2/user`,
      `${API}/v7/deployments?limit=100&since=${Date.UTC(2020, 2, 20)}&until=${Date.UTC(2020, 2, 21) - 1}`,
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

  test("--api must be a URL", async () => {
    const r = await run(["--api", "not a url"], machine({ VERCEL_TOKEN: "t" }).auth);
    expect(r).toMatchObject({ code: 2, stdout: "" });
  });
});
