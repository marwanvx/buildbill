import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeEach, expect, test, vi } from "vitest";
import * as renderer from "../src/report/card.ts";
import { redact } from "../src/report/redact.ts";
import { reportOf } from "../src/report/report.ts";
import { createClient } from "../src/vercel/client.ts";
import { fetchBuilds } from "../src/vercel/deployment.ts";
import { listDeployments } from "../src/vercel/deployments.ts";
import { API, detailByUid, listPage, run, tempMachine, useMockApi } from "./harness.ts";

const api = useMockApi();
const token = "card-canary-token";
const machine = tempMachine({ VERCEL_TOKEN: token });
afterAll(machine.cleanup);
beforeEach(() => api.use(listPage("list/attribution"), detailByUid));
const now = Date.UTC(2020, 3, 1, 12);
const card = (file: string, ...args: string[]) =>
  run(
    ["--api", API, "--team", "acme", "--card", file, ...args],
    machine.auth,
    undefined,
    () => now,
  );

test("mixed coverage prints the report and writes a 1200x630 PNG", async () => {
  const file = join(machine.auth.homedir, "out.png");
  const result = await card(file);
  expect(result).toMatchObject({ code: 0, stderr: "", consoleOutput: "" });
  expect(result.stdout).toContain("Total: 20.0 CPU minutes, $0.07 (estimate)");
  const png = readFileSync(file);
  expect(png.subarray(0, 8)).toEqual(Buffer.from("89504e470d0a1a0a", "hex"));
  expect(png.toString("ascii", 12, 16)).toBe("IHDR");
  expect(png.readUInt32BE(16)).toBe(1200);
  expect(png.readUInt32BE(20)).toBe(630);
}, 30_000);

async function reportInput() {
  const client = createClient({ baseUrl: API, token });
  const window = { sinceMs: Date.UTC(2020, 2, 3, 8), untilMs: now };
  const { deployments, unreadable } = await listDeployments({
    client,
    ...window,
    sleep: async () => {},
  });
  const builds = await fetchBuilds({ client, deployments });
  return { version: "1.2.3", scope: "acme", window, unreadable, builds };
}

test("card text shows only aggregates even with unredacted names and deployment ids", async () => {
  const report = reportOf(await reportInput());
  const card = renderer.cardText(report);
  expect(renderer.cardText(redact(report))).toEqual(card);
  const text = JSON.stringify(card);
  for (const name of [
    "acme",
    "acme-web",
    "acme-dev",
    "main",
    "cursor/fix-header-1a2b",
    "cursoragent",
    "dpl_",
    token,
  ]) {
    expect(text).not.toContain(name);
  }
  expect(card).toMatchObject({
    window: "2020-03-03 to 2020-04-01 (Pacific Time)",
    title: "Build CPU minutes",
    minutes: "20.0",
    cost: "$0.07 (estimate)",
    coverage: "2 of 4 builds had billing data",
    split: [
      { text: "People 12.0", percent: 60 },
      { text: "Coding agents 8.0", percent: 40 },
    ],
    counts: [
      { value: "0", label: "failed or canceled" },
      { value: "0", label: "superseded" },
      { value: "1", label: "machine switch" },
    ],
    brand: "buildbill beta",
    disclaimer: "Estimate from billed CPU time; not yet checked against a Vercel invoice.",
  });
});

test("demo cards label sample data beside beta", async () => {
  const report = reportOf(await reportInput());
  expect(renderer.cardText(report, true).brand).toBe("buildbill beta · Sample data");
});

test("missing billing data does not become a zero estimate", async () => {
  const input = await reportInput();
  const builds = input.builds.filter((b) => b.charge.kind === "unavailable");
  expect(renderer.cardText(reportOf({ ...input, builds }))).toMatchObject({
    minutes: "Unavailable",
    cost: "Cost unavailable",
    coverage: "0 of 2 builds had billing data",
    split: [],
  });
});

test("a missing directory preserves JSON and reports only the filesystem code", async () => {
  const result = await card(join(machine.auth.homedir, token, "out.png"), "--json");
  expect(JSON.parse(result.stdout)).toMatchObject({ total: { cpuMs: 1_200_000 } });
  expect(result.code).toBe(1);
  expect(result.stderr).toBe("buildbill: --card write failed (ENOENT)\n");
}, 30_000);

test("a renderer error cannot print a private code, name or message", async () => {
  const path = join(machine.auth.homedir, token, "out.png");
  const error = Object.assign(new Error(path), { name: token, code: token });
  const render = vi.spyOn(renderer, "renderCard").mockRejectedValueOnce(error);
  try {
    const result = await card(path);
    expect(result.stdout).toContain("Total: 20.0 CPU minutes");
    expect(result.code).toBe(1);
    expect(result.stderr).toBe("buildbill: --card render failed (Error)\n");
  } finally {
    render.mockRestore();
  }
});
