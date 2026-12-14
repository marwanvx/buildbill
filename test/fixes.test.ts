import { spawnSync } from "node:child_process";
import fc from "fast-check";
import { expect, test } from "vitest";
import { fixes } from "../src/analysis/fixes.ts";
import { type Build, chargeOf } from "../src/model/build.ts";
import { cpuMs, microUsd } from "../src/model/money.ts";
import { renderFixes, renderFixSnippet } from "../src/report/fixes.ts";
import { reportOf } from "../src/report/report.ts";
import { renderReport } from "../src/report/terminal.ts";

const bot = "dependabot[bot]";
function build(createdAt: number, overrides: Partial<Build> = {}): Build {
  return {
    uid: String(createdAt),
    createdAt,
    name: "web",
    target: null,
    charge: chargeOf(60_000),
    ...overrides,
  };
}

const author = (login: string) => ({ attribution: { gitUser: { login } } });

test("Dependabot previews", () => {
  const suggestions = fixes([build(1, author(bot)), build(2, author(bot))]);
  expect(suggestions).toEqual([
    {
      kind: "ignoreCommand",
      config: { logins: [bot] },
      builds: 2,
      cpuMs: 120_000,
      microUsd: 7_000,
    },
  ]);
  const [line] = renderFixes(suggestions);
  expect(line).toContain("ignoreCommand");
  expect(line).toContain("dependabot[bot]");
  expect(line).toContain("addresses 2 builds, 2.0 CPU minutes");
});

test("Production bot build", () => {
  expect(
    fixes([build(1, { ...author(bot), target: "production", gitSource: { ref: "main" } })]),
  ).toEqual([]);
});

const branch = (ref: string) => ({ ...author("alice"), gitSource: { ref } });
test("Two feature branches", () => {
  const suggestions = fixes([
    build(1, branch("feat-b")),
    build(2, { ...branch("feat-a"), charge: chargeOf(180_000) }),
  ]);
  expect(suggestions).toEqual([
    {
      kind: "deploymentEnabled",
      config: { branches: ["feat-a", "feat-b"] },
      builds: 2,
      cpuMs: 240_000,
      microUsd: 14_000,
    },
  ]);
  const [line] = renderFixes(suggestions);
  expect(line).toContain('{"git":{"deploymentEnabled":{"feat-a":false,"feat-b":false}}}');
  expect(line).toContain("addresses 2 builds, 4.0 CPU minutes");
});

test("top five aggregate remaining previews after bots and agents, with no unavailable branches", () => {
  const builds = ["f", "e", "d", "c", "b", "a", "f", "unavailable", ""].map((ref, i) =>
    build(i, branch(ref)),
  );
  expect(
    fixes([
      ...builds,
      build(10, { ...branch("e"), ...author("Copilot"), charge: chargeOf(5) }),
      build(11, { ...branch("a"), ...author(bot), charge: chargeOf(4) }),
      build(12, { ...branch("g"), ...author(bot), charge: chargeOf(undefined) }),
      build(13, { gitSource: { ref: "a" }, creator: { type: "app", username: "installer" } }),
    ]),
  ).toEqual([
    {
      kind: "ignoreCommand",
      config: { logins: ["Copilot", bot] },
      builds: 2,
      cpuMs: 9,
      microUsd: 1,
    },
    {
      kind: "deploymentEnabled",
      config: { branches: ["a", "f", "b", "c", "d"] },
      builds: 7,
      cpuMs: 420_000,
      microUsd: 24_500,
    },
  ]);
});

const standard = { purchaseType: "standard", cores: 4 };
const enhanced = { purchaseType: "enhanced", cores: 12, machineSelectionType: "elastic" };
test("Elastic move to enhanced", () => {
  const suggestions = fixes([
    build(3, { machine: enhanced, charge: chargeOf(720_000), target: "production" }),
    build(1, { machine: standard }),
    build(2, { machine: enhanced, charge: chargeOf(720_000) }),
    build(4, { machine: enhanced, projectId: "other" }),
    build(5, { machine: enhanced, charge: chargeOf(undefined) }),
  ]);
  expect(suggestions).toEqual([
    {
      kind: "buildMachine",
      config: { project: "web", machine: "standard" },
      builds: 2,
      cpuMs: 1_440_000,
      microUsd: 84_000,
    },
  ]);
  const [line] = renderFixes(suggestions);
  expect(line).toContain('Project "web"');
  expect(line).toContain('"buildMachineSelection":"fixed","buildMachineType":"standard"');
  expect(line).toContain("addresses 2 builds, 24.0 CPU minutes");
});

test("Move chosen by the team", () => {
  expect(
    fixes([
      build(1, { machine: standard }),
      build(2, { machine: { ...enhanced, machineSelectionType: "fixed" } }),
    ]),
  ).toEqual([]);
});

test("each elastic increase counts only its own run and needs a supported previous type", () => {
  const machines = [
    standard,
    enhanced,
    { ...standard, machineSelectionType: "elastic" },
    enhanced,
    { ...enhanced, purchaseType: "future", cores: 4 },
    enhanced,
  ];
  expect(fixes(machines.map((machine, i) => build(i, { machine })))).toEqual([
    {
      kind: "buildMachine",
      config: { project: "web", machine: "standard" },
      builds: 1,
      cpuMs: 60_000,
      microUsd: 3_500,
    },
    {
      kind: "buildMachine",
      config: { project: "web", machine: "standard" },
      builds: 1,
      cpuMs: 60_000,
      microUsd: 3_500,
    },
  ]);
});

test("report keeps the three fixes in order for rendering as JSON", () => {
  const builds = [
    build(1, { ...author(bot), machine: standard }),
    build(2, { ...branch("feat-a"), machine: enhanced }),
    build(3, branch("feat-b")),
    build(4, author("Copilot")),
  ];
  const report = reportOf({
    version: "test",
    scope: undefined,
    window: { sinceMs: 0, untilMs: 5 },
    unreadable: 0,
    builds,
  });
  expect(report.fixes.map((f) => JSON.parse(renderFixSnippet(f)))).toEqual([
    {
      ignoreCommand: `[ "$VERCEL_ENV" != "production" ] && { [ "$VERCEL_GIT_COMMIT_AUTHOR_LOGIN" = 'Copilot' ] || [ "$VERCEL_GIT_COMMIT_AUTHOR_LOGIN" = 'dependabot[bot]' ]; }`,
    },
    { git: { deploymentEnabled: { "feat-a": false, "feat-b": false } } },
    { resourceConfig: { buildMachineSelection: "fixed", buildMachineType: "standard" } },
  ]);
});

const totals = { builds: 1, cpuMs: cpuMs(60_000), microUsd: microUsd(cpuMs(60_000)) };

test("ignoreCommand skips matching previews and keeps production builds", () => {
  const json = renderFixSnippet({
    ...totals,
    kind: "ignoreCommand",
    config: { logins: ["Copilot", bot] },
  });
  const command: string = JSON.parse(json).ignoreCommand;
  function status(environment: string, login: string) {
    return spawnSync("sh", ["-c", command], {
      env: { ...process.env, VERCEL_ENV: environment, VERCEL_GIT_COMMIT_AUTHOR_LOGIN: login },
    }).status;
  }
  for (const login of ["Copilot", bot]) {
    expect(status("production", login)).toBe(1);
    expect(status("preview", login)).toBe(0);
  }
  expect(status("preview", "alice")).toBe(1);
});

test("arbitrary login round-trips through JSON and one single-quoted shell word", () => {
  fc.assert(
    fc.property(
      fc.oneof(fc.string(), fc.constantFrom("a'b", 'a"b', "\\", "$HOME", "`id`", "\n", "\0", "👋")),
      (login) => {
        const json = renderFixSnippet({
          ...totals,
          kind: "ignoreCommand",
          config: { logins: [login] },
        });
        const command: string = JSON.parse(json).ignoreCommand;
        const match = /\[ "\$VERCEL_GIT_COMMIT_AUTHOR_LOGIN" = '((?:[^']|'"'"')*)' \]/u.exec(
          command,
        );
        expect(match?.[1]?.replaceAll(`'"'"'`, "'")).toBe(login);
      },
    ),
  );
});

test("any branch name is an exact JSON key", () => {
  fc.assert(
    fc.property(
      fc.oneof(fc.string(), fc.constantFrom("__proto__", "\n", "💡", "\0", '"')),
      (name) => {
        const json = renderFixSnippet({
          ...totals,
          kind: "deploymentEnabled",
          config: { branches: [name] },
        });
        expect(JSON.parse(json)).toEqual({ git: { deploymentEnabled: { [name]: false } } });
      },
    ),
  );
});

test("Wording", () => {
  const lines = renderFixes(
    fixes([
      build(1, { ...author(bot), machine: standard }),
      build(2, { ...branch("feat-a"), machine: enhanced }),
      build(3, author(bot)),
    ]),
  );
  expect(lines).toHaveLength(4);
  for (const line of lines.slice(0, -1)) expect(line).toContain("addresses");
  expect(lines[0]).toContain("combine with your existing ignoreCommand");
  expect(lines[0]).toContain("2 builds, 2.0 CPU minutes, $0.01");
  expect(lines[2]).toContain("web");
  expect(lines.at(-1)).toContain("Fixes may overlap");
  expect(lines.at(-1)).toMatch(/buildbill changes nothing\.$/);
  expect(lines.join(" ")).not.toMatch(/sav(e|ings)/i);
});

test("a NUL cannot occur in a shell variable, so leave that preview for the branch rule", () => {
  expect(fixes([build(1, { ...branch("feat"), ...author("a\0[bot]") })])).toMatchObject([
    { kind: "deploymentEnabled" },
  ]);
});

test("control characters stay escaped without changing branch keys", () => {
  const ref = "feat\u009b31m";
  const [line] = renderFixes(fixes([build(1, branch(ref))]));
  expect(line).not.toMatch(/\p{Cc}/u);
  expect(line).toContain("feat\\u009b31m");
});

test("format characters in branches are hidden in labels and escaped in snippets", () => {
  const ref = "feat\u202e\u{e0001}";
  const report = reportOf({
    version: "test",
    scope: undefined,
    window: { sinceMs: 0, untilMs: 5 },
    unreadable: 0,
    builds: [build(1, branch(ref))],
  });
  const text = renderReport(report);
  expect(text).not.toMatch(/\p{Cf}/u);
  expect(text).toContain("feat??");
  expect(text).toContain("feat\\u202e\\udb40\\udc01");
  expect(report.fixes.map((fix) => JSON.parse(renderFixSnippet(fix)))).toEqual([
    { git: { deploymentEnabled: { [ref]: false } } },
  ]);
});
