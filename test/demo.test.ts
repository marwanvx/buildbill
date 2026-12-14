import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, expect, test } from "vitest";
import { run, tempMachine, useMockApi } from "./harness.ts";

const api = useMockApi();
const machine = tempMachine();
afterAll(machine.cleanup);
const auth = {
  ...machine.auth,
  env: {
    get VERCEL_TOKEN(): never {
      throw new Error("demo checked the token");
    },
  },
  readFile(): never {
    throw new Error("demo read saved credentials or scope");
  },
};

test("--demo prints a labeled offline report without TTY progress", async () => {
  const result = await run(["--demo"], auth, undefined, undefined, true, true);
  expect(result).toMatchObject({ code: 0, stderr: "" });
  expect(result.stdout).toMatch(/^Sample data from the Vercel CLI's test fixtures/);
  expect(result.stdout).toContain("Total: 20.0 CPU minutes, $0.07 (estimate)");
  expect(result.stdout).not.toContain("New Pro teams keep 30 days");
  expect(result.stdout).not.toContain("\x1b");
  expect(api.seen()).toEqual([]);
});

test("--demo supports redacted JSON and a card together", async () => {
  const file = join(machine.auth.homedir, "demo.png");
  const result = await run(["--demo", "--json", "--redact", "--card", file], auth);
  expect(result).toMatchObject({ code: 0, stderr: "" });
  expect(JSON.parse(result.stdout)).toMatchObject({
    demo: expect.stringContaining("Vercel CLI's test fixtures"),
    scope: "team",
    window: { since: "2020-03-20", until: "2020-03-20", timeZone: "Pacific Time" },
    coverage: { total: 4, withBilling: 2, unavailable: 2, failed: 0 },
    total: { cpuMs: 1200000 },
  });
  expect(result.stdout).not.toContain("New Pro teams keep 30 days");
  expect(result.stdout).not.toContain("acme");
  expect(readFileSync(file).toString("ascii", 12, 16)).toBe("IHDR");
  expect(api.seen()).toEqual([]);
}, 30_000);

test.each(["--api", "--team", "--since", "--until"])("--demo rejects %s", async (flag) => {
  expect(await run(["--demo", flag, "value"], auth)).toMatchObject({
    code: 2,
    stdout: "",
    stderr: "buildbill: --demo uses fixed sample data\n",
  });
});
