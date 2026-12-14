import { readFileSync } from "node:fs";
import { HttpResponse, http } from "msw";
import { afterAll, expect, test } from "vitest";
import { chargeOf } from "../src/model/build.ts";
import { toJson } from "../src/report/json.ts";
import { reportOf } from "../src/report/report.ts";
import { parseDeploymentBilling } from "../src/vercel/deployment.ts";
import {
  API,
  detailByUid,
  fixtureBody,
  fixtureDeployment,
  isRecord,
  listOf,
  listPage,
  run,
  tempMachine,
  useMockApi,
  whoamiOk,
} from "./harness.ts";

const api = useMockApi();
const machine = tempMachine({ VERCEL_TOKEN: "test-token" });
afterAll(machine.cleanup);
const now = Date.UTC(2020, 3, 1, 12);
const json = (...args: string[]) =>
  run(["--api", API, "--json", ...args], machine.auth, undefined, () => now, true);

test("mixed coverage prints one formatted JSON report even on a TTY", async () => {
  api.use(listPage("list/attribution"), detailByUid);
  const result = await json("--team", "acme");
  expect(result).toMatchObject({ code: 0, stderr: "", consoleOutput: "" });
  const value: unknown = JSON.parse(result.stdout);
  expect(result.stdout).toBe(`${JSON.stringify(value, null, 2)}\n`);
  expect(value).toMatchObject({
    schemaVersion: 1,
    version: "1.2.3",
    scope: "acme",
    window: {
      since: "2020-03-03",
      until: "2020-04-01",
      sinceMs: Date.UTC(2020, 2, 3, 8),
      untilMs: now,
      timeZone: "Pacific Time",
    },
    coverage: { total: 4, withBilling: 2, unavailable: 2, failed: 0, unreadable: 0 },
    price: { microUsdPerCpuMinute: 3500, source: "https://vercel.com/docs/pricing" },
    total: { builds: 2, cpuMs: 1_200_000, microUsd: 70_000 },
    breakdowns: ["branch", "author", "actor", "project", "target", "machine"].map((name) => ({
      name,
    })),
    machineSwitches: [{ uid: "dpl_git-github-production", elastic: false }],
    fixes: [
      {
        kind: "pullRequestOnly",
        config: { preset: "Only build previews for pull requests" },
        builds: 1,
        cpuMs: 480_000,
        microUsd: 28_000,
        snippet: '"Only build previews for pull requests"',
      },
      {
        kind: "ignoreCommand",
        config: { logins: ["cursoragent"] },
        builds: 1,
        cpuMs: 480_000,
        microUsd: 28_000,
        snippet: expect.stringContaining("cursoragent"),
      },
    ],
  });
});

test("a forbidden detail is separate from missing CPU and excluded from totals", async () => {
  api.use(
    listOf(["elastic-12-cores", "seconds-no-billing", "refreshed-4-cores"], now),
    http.get(
      `${API}/v13/deployments/dpl_refreshed-4-cores`,
      () => new HttpResponse(null, { status: 403 }),
    ),
    detailByUid,
  );
  const result = await json("--team", "acme");
  expect(result.code).toBe(0);
  expect(JSON.parse(result.stdout)).toMatchObject({
    coverage: { total: 3, withBilling: 1, unavailable: 1, failed: 1, unreadable: 0 },
    total: { builds: 1, cpuMs: 720_000, microUsd: 42_000 },
  });
});

test("HTTP 401 leaves stdout empty and reports the rejection on stderr", async () => {
  api.use(http.get(`${API}/v2/user`, () => new HttpResponse(null, { status: 401 })));
  const result = await json();
  expect(result).toMatchObject({ code: 1, stdout: "" });
  expect(result.stderr).toContain("Vercel rejected the token (HTTP 401)");
});

test("invalid arguments leave stdout empty and keep exit code 2", async () => {
  const result = await json("--since", "invalid");
  expect(result).toMatchObject({ code: 2, stdout: "" });
  expect(result.stderr).toContain("Usage: buildbill");
});

test("golden build reports exact integer CPU and money on a personal account", async () => {
  api.use(whoamiOk, listOf(["elastic-12-cores"], now), detailByUid);
  const result = await json();
  expect(result.code).toBe(0);
  expect(JSON.parse(result.stdout)).toMatchObject({
    scope: null,
    total: { builds: 1, cpuMs: 720_000, microUsd: 42_000 },
  });
});

const detail = parseDeploymentBilling(fixtureBody("inspect/elastic-12-cores"));
const golden = {
  ...fixtureDeployment("dpl_elastic-12-cores", now),
  charge: chargeOf(detail?.duration?.cpuTimeForBilling),
};
const context = {
  version: "1.2.3",
  scope: undefined,
  window: { sinceMs: now, untilMs: now },
  unreadable: 0,
};

test("no gitSource.ref gives an unavailable branch with a null key", () => {
  const value = toJson(reportOf({ ...context, builds: [golden] }));
  expect(value.breakdowns.find((b) => b.name === "branch")?.rows).toMatchInlineSnapshot(`
    [
      {
        "builds": 1,
        "cpuMs": 720000,
        "key": null,
        "kind": "unavailable",
        "microUsd": 42000,
      },
    ]
  `);
});

test("all eight distinct keys and the unavailable row survive without collapsing", () => {
  const keys = Array.from({ length: 8 }, (_, i) => `branch-${i}`);
  const named = keys.map((ref) => ({ ...golden, uid: `dpl_${ref}`, gitSource: { ref } }));
  const value = toJson(reportOf({ ...context, builds: [...named, golden] }));
  const rows = value.breakdowns.find((b) => b.name === "branch")?.rows;
  expect(rows?.map((row) => row.key)).toEqual([...keys.map((ref) => `acme-web/${ref}`), null]);
});

function paths(value: unknown, prefix = ""): string[] {
  if (Array.isArray(value)) return value.flatMap((item) => paths(item, `${prefix}[]`));
  if (!isRecord(value)) return [];
  return Object.entries(value).flatMap(([key, child]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return [path, ...paths(child, path)];
  });
}

test("docs/JSON.md lists exactly the emitted paths across mixed coverage and all fix kinds", async () => {
  api.use(whoamiOk, listPage("list/attribution"), detailByUid);
  const mixed = await json();
  // Make main a preview and start on four cores so both branch and machine fixes apply.
  const page = JSON.stringify(fixtureBody("list/attribution"))
    .replace('"production"', "null")
    .replaceAll("dpl_cli-staging-minimal", "dpl_refreshed-4-cores");
  api.use(http.get(`${API}/v7/deployments`, () => new HttpResponse(page)));
  const extra = await json();
  expect(JSON.parse(extra.stdout).fixes).toContainEqual(
    expect.objectContaining({
      kind: "deploymentEnabled",
      config: { project: "acme-web", branches: ["main"] },
      snippet: '{"git":{"deploymentEnabled":{"main":false}}}',
    }),
  );
  const demo = await run(["--demo", "--json"], machine.auth);
  const emitted = [mixed, extra, demo].flatMap(({ stdout }) => paths(JSON.parse(stdout)));
  const turbo = parseDeploymentBilling(fixtureBody("inspect/machine-turbo-30-cores"))
    ?.resourceConfig?.buildMachine;
  const fixed = toJson(
    reportOf({ ...context, builds: [{ ...golden, name: "web", machine: turbo }] }),
  );
  emitted.push(...paths(fixed));
  const doc = readFileSync(new URL("../docs/JSON.md", import.meta.url), "utf8");
  const documented = Array.from(doc.matchAll(/^\| `([^`]+)` \|/gm), (match) => match[1]);
  expect(documented.sort()).toEqual([...new Set(emitted)].sort());
});

test("Pacific days reconcile across midnight, including empty dates and unavailable builds", () => {
  const midnight = Date.parse("2026-03-09T07:00Z");
  const value = toJson(
    reportOf({
      ...context,
      window: { sinceMs: Date.parse("2026-03-07T08:00Z"), untilMs: midnight + 1 },
      builds: [
        { ...golden, createdAt: midnight - 1 },
        { ...golden, createdAt: midnight, uid: "second" },
        { ...golden, createdAt: midnight + 1, uid: "third", charge: chargeOf(undefined) },
      ],
    }),
  );
  expect(value.days).toEqual([
    { date: "2026-03-07", builds: 0, withBilling: 0, cpuMs: 0, microUsd: 0 },
    { date: "2026-03-08", builds: 1, withBilling: 1, cpuMs: 720000, microUsd: 42000 },
    { date: "2026-03-09", builds: 2, withBilling: 1, cpuMs: 720000, microUsd: 42000 },
  ]);
  expect(value.days.reduce((sum, day) => sum + day.cpuMs, 0)).toBe(value.total.cpuMs);
});
