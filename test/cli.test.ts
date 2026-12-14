import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { afterEach, describe, expect, test } from "vitest";
import pkg from "../package.json" with { type: "json" };
import { NO_TOKEN_HINT } from "../src/vercel/auth.ts";
import { API, run, tempMachine, useMockApi, whoamiOk } from "./harness.ts";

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

    Shows where a Vercel team's Build CPU bill went (beta: this version only checks that you are signed in).

    Options:
      --api <url>  Vercel API base URL, for testing against a mock
      --version    Print the version
      --help       Print this help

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
    api.use(whoamiOk);
    const r = await run(["--api", API], machine({ VERCEL_TOKEN: "env-token" }).auth);
    expect(r).toMatchObject({ code: 0, stderr: "" });
    expect(r.stdout).toMatchInlineSnapshot(`
      "buildbill 1.2.3 (beta): signed in as jdoe; reports arrive in the next milestone.
      "
    `);
    expect(api.seen()).toEqual([
      { method: "GET", url: `${API}/v2/user`, authorization: "Bearer env-token" },
    ]);
  });

  test("the token the Vercel CLI stored in auth.json reaches the mock API", async () => {
    api.use(whoamiOk);
    const m = machine();
    m.writeAuthJson({ token: "file-token" });
    const r = await run(["--api", API], m.auth);
    expect(r.code).toBe(0);
    expect(api.seen().map((s) => s.authorization)).toEqual(["Bearer file-token"]);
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
