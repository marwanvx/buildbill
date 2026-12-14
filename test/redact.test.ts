import fc from "fast-check";
import { HttpResponse, http } from "msw";
import { afterAll, expect, test } from "vitest";
import { type Build, chargeOf } from "../src/model/build.ts";
import { toJson } from "../src/report/json.ts";
import { redact } from "../src/report/redact.ts";
import { reportOf } from "../src/report/report.ts";
import { renderReport } from "../src/report/terminal.ts";
import { parseDeploymentBilling } from "../src/vercel/deployment.ts";
import {
  API,
  detailByUid,
  fixtureBody,
  fixtureDeployment,
  run,
  tempMachine,
  useMockApi,
} from "./harness.ts";

const api = useMockApi();
const machine = tempMachine({ VERCEL_TOKEN: "test-token" });
afterAll(machine.cleanup);
const now = Date.UTC(2020, 3, 1, 12);
const branch = "customer-acme-migration";

async function output(...args: string[]) {
  const page = JSON.stringify(fixtureBody("list/attribution"))
    .replace('"main"', JSON.stringify(branch))
    .replace('"production"', "null")
    .replaceAll("dpl_cli-staging-minimal", "dpl_refreshed-4-cores");
  api.use(
    http.get(`${API}/v7/deployments`, () => new HttpResponse(page)),
    detailByUid,
  );
  const result = await run(
    ["--api", API, "--team", "acme", ...args],
    machine.auth,
    undefined,
    () => now,
  );
  expect(result).toMatchObject({ code: 0, stderr: "" });
  return result.stdout;
}

test("terminal and JSON hide the customer branch and show branch-1 with the same CPU", async () => {
  const terminal = await output("--redact");
  expect(terminal).toContain("(beta): a team, ");
  const json = await output("--redact", "--json");
  for (const text of [terminal, json])
    expect(text).not.toMatch(/acme|cursoragent|cursor\/fix-header|dpl_/);
  expect(terminal).toMatch(/project-1\/branch-1\s+12\.0 CPU minutes/);
  expect(JSON.parse(json)).toMatchObject({
    scope: "team",
    breakdowns: expect.arrayContaining([
      {
        name: "branch",
        rows: [
          { kind: "key", key: "project-1/branch-1", builds: 1, cpuMs: 720_000, microUsd: 42_000 },
          { kind: "key", key: "project-1/branch-2", builds: 1, cpuMs: 480_000, microUsd: 28_000 },
          { kind: "unavailable", key: null, builds: 1, cpuMs: 240_000, microUsd: 14_000 },
        ],
      },
    ]),
    machineSwitches: [
      { project: "project-1", projectKey: "project-2", uid: "" },
      { project: "project-1", projectKey: "project-2", uid: "" },
    ],
  });
});

test("redacted fixes warn before the first snippet", async () => {
  const warning = "Names are placeholders: run without --redact before copying a fix.";
  expect(await output("--redact")).toContain(`Fixes:\n  ${warning}\n  Deployments`);
  expect(await output()).not.toContain(warning);
});

test("fix configs and rendered snippets reuse the breakdown placeholders", async () => {
  const snippet = '{"git":{"deploymentEnabled":{"branch-1":false}}}';
  expect(await output("--redact")).toContain(`Project "project-1" vercel.json: ${snippet}`);
  expect(JSON.parse(await output("--redact", "--json"))).toMatchObject({
    fixes: [
      { kind: "pullRequestOnly" },
      {
        kind: "ignoreCommand",
        config: { logins: ["login-2"] },
        snippet: expect.stringContaining("'login-2'"),
      },
      {
        kind: "deploymentEnabled",
        config: { project: "project-1", branches: ["branch-1"] },
        snippet,
      },
      { kind: "buildMachine", config: { project: "project-1", machine: "standard" } },
    ],
  });
});

const figures = (json: string) => json.match(/"(?:cpuMs|microUsd)":\s*\d+/g);

test("the same window has identical totals and line items with and without --redact", async () => {
  const plain = await output("--json");
  expect(plain).toContain(branch);
  expect(figures(await output("--json", "--redact"))).toEqual(figures(plain));
  const costs = /[\d,.]+ CPU minutes, \$[\d,.]+/g;
  expect((await output("--redact")).match(costs)).toEqual((await output()).match(costs));
});

test("--redact hides an inaccessible saved team on stderr", async () => {
  machine.writeConfigJson({ currentTeam: "team_saved" });
  api.use(http.get(`${API}/v7/deployments`, () => new HttpResponse(null, { status: 403 })));
  const result = await run(["--api", API, "--redact"], machine.auth);
  expect(result.stderr).toContain("HTTP 403");
  expect(result.stderr).not.toContain("team_saved");
});

const context = {
  version: "1.2.3",
  window: { sinceMs: now, untilMs: now },
  unreadable: 0,
  scope: "private-team",
};
function build(name: string): Build {
  const detail = parseDeploymentBilling(fixtureBody(`inspect/${name}`));
  return {
    ...fixtureDeployment(`dpl_${name}`, now),
    machine: detail?.resourceConfig?.buildMachine,
    charge: chargeOf(detail?.duration?.cpuTimeForBilling),
  };
}
const standard = build("refreshed-4-cores");
const elastic = build("elastic-12-cores");

test("shared refs get distinct placeholders and reuse the project CPU ranking", () => {
  const preview = build("cursor-origin-preview");
  const builds = [elastic, preview, preview].map((base, i) => ({
    ...base,
    uid: `dpl_${i}`,
    name: i === 0 ? "web" : "docs",
    projectId: i === 0 ? "prj_web" : "prj_docs",
    gitSource: { type: "github", ref: i === 2 ? "topic/sub" : "main" },
    target: null,
  }));
  const safe = redact(reportOf({ ...context, builds }));
  expect(safe.breakdowns.find((b) => b.name === "branch")?.rows.map((r) => r.label)).toEqual([
    "project-2/branch-1",
    "project-1/branch-2",
    "project-1/branch-3",
  ]);
  expect(safe.fixes).toMatchObject([
    { kind: "pullRequestOnly", builds: 3 },
    { config: { project: "project-1", branches: ["branch-2", "branch-3"] } },
    { config: { project: "project-2", branches: ["branch-1"] } },
  ]);
});

test("switch-only projects get placeholders even when the project has no billing data", () => {
  const unbilled = build("v0-web-no-billing");
  const builds = [standard, elastic].map((b, i) => ({
    ...b,
    createdAt: now + i,
    name: "private-app",
    projectId: "private-id",
    charge: unbilled.charge,
  }));
  const result = redact(reportOf({ ...context, builds }));
  expect(result.machineSwitches).toMatchObject([
    { project: "project-1", projectKey: "project-2", uid: "" },
  ]);
  expect(result.fixes).toMatchObject([{ kind: "buildMachine", config: { project: "project-1" } }]);
});

test("arbitrary names disappear from both renderers while every CPU and money figure survives", () => {
  // A private prefix avoids accidental matches against fixed text like "team" and JSON keys.
  const name = fc.string().map((s) => `private-${s}`);
  fc.assert(
    fc.property(
      name,
      fc.array(
        fc.record({
          name,
          ref: fc.oneof(name, fc.constant("private-shared")),
          login: name,
          bot: fc.boolean(),
          base: fc.constantFrom(standard, elastic),
        }),
        { minLength: 1 },
      ),
      (scope, entries) => {
        const builds: Build[] = entries.map(({ base, name, ref, login, bot }, i) => ({
          ...base,
          uid: `dpl_${i}`,
          createdAt: now + i,
          name,
          projectId: "private-id",
          gitSource: { ref },
          attribution: { gitUser: { login, type: bot ? "Bot" : "User" } },
          readyState: "ERROR",
          ready: now + entries.length,
        }));
        const report = reportOf({ ...context, scope, builds });
        const before = JSON.stringify(toJson(report));
        const safe = redact(report);
        expect(safe.failedOrCanceled).toEqual({ ...report.failedOrCanceled, uids: [] });
        expect(safe.superseded).toEqual({ ...report.superseded, uids: [] });
        for (const group of report.breakdowns) {
          if (["actor", "target", "machine"].includes(group.name))
            expect(safe.breakdowns).toContainEqual(group);
        }
        const json = JSON.stringify(toJson(safe));
        for (const text of [renderReport(safe), json]) expect(text).not.toMatch(/private-|dpl_/);
        expect(figures(json)).toEqual(figures(before));
        expect(JSON.stringify(toJson(report))).toBe(before);
      },
    ),
  );
});

test("shared project names keep separate costs and matching redacted fixes", () => {
  const builds = ["prj_a", "prj_b"].map((projectId) => ({
    ...standard,
    uid: projectId,
    name: "web",
    projectId,
    target: null,
    gitSource: { type: "github", ref: "main" },
  }));
  const report = reportOf({ ...context, builds });
  expect(report.breakdowns.find((b) => b.name === "branch")?.rows).toMatchObject([
    { label: "prj_a/main", builds: 1 },
    { label: "prj_b/main", builds: 1 },
  ]);
  expect(report.breakdowns.find((b) => b.name === "project")?.rows.map((r) => r.label)).toEqual([
    "prj_a",
    "prj_b",
  ]);
  const safe = redact(report);
  expect(safe.breakdowns.find((b) => b.name === "branch")?.rows.map((r) => r.label)).toEqual([
    "project-1/branch-1",
    "project-2/branch-2",
  ]);
  expect(safe.fixes.filter((f) => f.kind === "deploymentEnabled")).toMatchObject([
    { config: { project: "project-1", branches: ["branch-1"] } },
    { config: { project: "project-2", branches: ["branch-2"] } },
  ]);
});

test("renamed projects reuse redacted branch rows in every fix", () => {
  const builds = ["old", "new", "web"].map(
    (name, i): Build => ({
      ...standard,
      uid: String(i),
      createdAt: now + i,
      name,
      projectId: "prj_a",
      target: i === 2 ? "production" : null,
      gitSource: { type: "github", ref: i === 2 ? "release" : "main" },
    }),
  );
  const safe = redact(reportOf({ ...context, builds }));
  const rows = safe.breakdowns.find((b) => b.name === "branch")?.rows.map((r) => r.label);
  const fixes = safe.fixes.filter((f) => f.kind === "deploymentEnabled");
  expect(fixes).toHaveLength(1);
  for (const { config } of fixes) {
    for (const ref of config.branches) expect(rows).toContain(`${config.project}/${ref}`);
  }
  expect(rows).toEqual(["project-1/branch-1", "project-1/branch-1", "project-1/branch-2"]);
});

test("a project named unavailable stays distinct from a missing project on the same ref", () => {
  const gitSource = { type: "github", ref: "main" };
  const builds = [
    { ...elastic, name: "unavailable", projectId: "prj_a", target: null, gitSource },
    { ...standard, name: undefined, projectId: undefined, target: null, gitSource },
  ];
  const safe = redact(reportOf({ ...context, builds }));
  expect(safe.breakdowns.find((b) => b.name === "branch")?.rows).toMatchObject([
    { label: "project-1/branch-1", builds: 1 },
    { label: "unavailable/branch-2", builds: 1 },
  ]);
  expect(safe.fixes.filter((f) => f.kind === "deploymentEnabled")).toMatchObject([
    { config: { project: "project-1", branches: ["branch-1"] } },
  ]);
});
