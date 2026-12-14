import { spawnSync } from "node:child_process";
import fc from "fast-check";
import { expect, test } from "vitest";
import { fixes } from "../src/analysis/fixes.ts";
import { type Build, chargeOf } from "../src/model/build.ts";
import { cpuMs, microUsd } from "../src/model/money.ts";
import { renderFixes, renderFixSnippet } from "../src/report/fixes.ts";
import { reportOf } from "../src/report/report.ts";
import { renderReport } from "../src/report/terminal.ts";

const preset = "Only build previews for pull requests";
const prOnly = { kind: "pullRequestOnly", config: { preset } };
const bot = "dependabot[bot]";
function build(createdAt: number, overrides: Partial<Build> = {}): Build {
  return {
    uid: String(createdAt),
    createdAt,
    name: "web",
    target: null,
    gitSource: { type: "github" },
    charge: chargeOf(60_000),
    ...overrides,
  };
}

const author = (login: string) => ({ attribution: { gitUser: { login } } });

test("staging builds by a bot never count toward the preview-only ignoreCommand", () => {
  const kinds = fixes([build(1, { ...author(bot), target: "staging" })]).map((f) => f.kind);
  expect(kinds).not.toContain("ignoreCommand");
});

test("Dependabot previews", () => {
  const suggestions = fixes([build(1, author(bot)), build(2, author(bot))]);
  expect(suggestions).toEqual([
    { ...prOnly, builds: 2, cpuMs: 120_000, microUsd: 7_000 },
    {
      kind: "ignoreCommand",
      config: { logins: [bot] },
      builds: 2,
      cpuMs: 120_000,
      microUsd: 7_000,
    },
  ]);
  const [, line] = renderFixes(suggestions);
  expect(line).toContain("ignoreCommand");
  expect(line).toContain("dependabot[bot]");
  expect(line).toContain("addresses 2 builds, 2.0 CPU minutes");
});

test("Production bot build", () => {
  expect(
    fixes([
      build(1, {
        ...author(bot),
        target: "production",
        gitSource: { type: "github", ref: "main" },
      }),
    ]),
  ).toEqual([]);
});

const branch = (ref: string) => ({ ...author("alice"), gitSource: { type: "github", ref } });
test("Two feature branches", () => {
  const suggestions = fixes([
    build(1, branch("feat-b")),
    build(2, { ...branch("feat-a"), charge: chargeOf(180_000) }),
  ]);
  expect(suggestions).toEqual([
    { ...prOnly, builds: 2, cpuMs: 240_000, microUsd: 14_000 },
    {
      kind: "deploymentEnabled",
      config: { project: "web", branches: ["feat-a", "feat-b"] },
      builds: 2,
      cpuMs: 240_000,
      microUsd: 14_000,
    },
  ]);
  const [, line] = renderFixes(suggestions);
  expect(line).toContain(
    'Project "web" vercel.json: {"git":{"deploymentEnabled":{"feat-a":false,"feat-b":false}}}',
  );
  expect(line).toContain("addresses 2 builds, 4.0 CPU minutes");
});

test("production protects only its own project's branch even without billing", () => {
  const suggestions = fixes([
    build(1, { ...branch("main"), projectId: "prj_web" }),
    build(2, { ...branch("main"), name: "docs" }),
    build(3, { ...branch("feature"), projectId: "prj_web", charge: chargeOf(120_000) }),
    build(0, {
      ...branch("main"),
      projectId: "prj_web",
      name: "old-web",
      target: "production",
      charge: chargeOf(undefined),
    }),
    build(5, { ...branch("unknown"), name: undefined }),
    build(6, { ...branch("release"), name: undefined, projectId: "prj_web" }),
    build(7, { ...branch("release"), target: "production" }),
    build(8, branch("feature")),
  ]);
  expect(suggestions).toMatchObject([
    { ...prOnly, builds: 3, cpuMs: 240_000 },
    {
      kind: "deploymentEnabled",
      config: { project: "web", branches: ["feature"] },
      builds: 2,
      cpuMs: 180_000,
    },
    {
      kind: "deploymentEnabled",
      config: { project: "docs", branches: ["main"] },
      builds: 1,
      cpuMs: 60_000,
    },
  ]);
});

test("a reused project name alone cannot identify a preview or rule out production", () => {
  expect(
    fixes([
      build(1, { ...branch("main"), projectId: "prj_old" }),
      build(2, { ...branch("main"), projectId: "prj_new" }),
      build(3, { ...branch("main"), target: "production" }),
      build(4, branch("feature")),
      build(5, { ...branch("docs"), projectId: "prj_new" }),
    ]),
  ).toMatchObject([prOnly, { config: { project: "prj_new", branches: ["docs"] } }]);
});

test("only the three projects with the most CPU addressed by their top five branches appear", () => {
  const builds = ["f", "e", "d", "c", "b", "a"].map((ref, i) => build(i, branch(ref)));
  expect(
    fixes([
      ...builds,
      build(6, { ...branch("a"), name: "blog" }),
      build(7, { ...branch("a"), name: "docs", charge: chargeOf(330_000) }),
      build(8, {
        ...branch("a"),
        name: undefined,
        projectId: "prj_api",
        charge: chargeOf(240_000),
      }),
      build(9, { ...branch("bot"), name: "blog", ...author(bot), charge: chargeOf(480_000) }),
    ]),
  ).toMatchObject([
    { ...prOnly, builds: 10, cpuMs: 1_470_000 },
    { kind: "ignoreCommand" },
    { config: { project: "docs", branches: ["a"] }, cpuMs: 330_000 },
    { config: { project: "web", branches: ["a", "b", "c", "d", "e"] }, cpuMs: 300_000 },
    { config: { project: "prj_api", branches: ["a"] }, cpuMs: 240_000 },
  ]);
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
      build(13, {
        gitSource: { type: "github", ref: "a" },
        creator: { type: "app", username: "installer" },
      }),
    ]),
  ).toEqual([
    { ...prOnly, builds: 10, cpuMs: 480_009, microUsd: 28_001 },
    {
      kind: "ignoreCommand",
      config: { logins: ["Copilot", bot] },
      builds: 2,
      cpuMs: 9,
      microUsd: 1,
    },
    {
      kind: "deploymentEnabled",
      config: { project: "web", branches: ["a", "f", "b", "c", "d"] },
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

test("an unsupported previous machine cannot become a fixed machine", () => {
  expect(
    fixes([
      build(1, { machine: { ...standard, purchaseType: "future" } }),
      build(2, { machine: enhanced }),
    ]),
  ).toEqual([]);
});

test("report keeps the four fixes in order for rendering as JSON", () => {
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
    preset,
    {
      ignoreCommand: `[ "$VERCEL_ENV" = "preview" ] && { [ "$VERCEL_GIT_COMMIT_AUTHOR_LOGIN" = 'Copilot' ] || [ "$VERCEL_GIT_COMMIT_AUTHOR_LOGIN" = 'dependabot[bot]' ]; }`,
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
  function status(environment: string | undefined, login: string) {
    return spawnSync("sh", ["-c", command], {
      env: { ...process.env, VERCEL_ENV: environment, VERCEL_GIT_COMMIT_AUTHOR_LOGIN: login },
    }).status;
  }
  for (const login of ["Copilot", bot]) {
    expect(status("production", login)).toBe(1);
    expect(status(undefined, login)).toBe(1);
    expect(status("development", login)).toBe(1);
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
          config: { project: "web", branches: [name] },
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
  expect(lines).toHaveLength(5);
  for (const line of lines.slice(0, -1)) expect(line).toContain("addresses");
  expect(lines[1]).toContain("combine with your existing ignoreCommand");
  expect(lines[1]).toContain("2 builds, 2.0 CPU minutes, $0.01");
  expect(lines[3]).toContain("web");
  expect(lines.at(-1)).toContain("Fixes may overlap");
  expect(lines.at(-1)).toMatch(/buildbill changes nothing\.$/);
  expect(lines.join(" ")).not.toMatch(/sav(e|ings)/i);
});

test("a NUL cannot occur in a shell variable, so leave that preview for the branch rule", () => {
  expect(fixes([build(1, { ...branch("feat"), ...author("a\0[bot]") })])).toMatchObject([
    prOnly,
    { kind: "deploymentEnabled" },
  ]);
});

test("control characters stay escaped without changing branch keys", () => {
  const ref = "feat\u009b31m";
  const [, line] = renderFixes(fixes([build(1, branch(ref))]));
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
    preset,
    { git: { deploymentEnabled: { [ref]: false } } },
  ]);
});

test("app redeploys, agent sources and shared human logins stay eligible for branch fixes", () => {
  expect(
    fixes([
      build(1, { ...branch("feat"), creator: { type: "app" } }),
      build(2, { ...branch("feat"), source: "v0-web" }),
      build(3, { ...branch("feat"), attribution: { gitUser: { login: "Shared", type: "Bot" } } }),
      build(4, { ...author("shared"), target: "production", charge: chargeOf(undefined) }),
      build(5, { attribution: { gitUser: { login: "robot", type: "Bot" } } }),
      build(6, author("COPILOT")),
    ]),
  ).toMatchObject([
    prOnly,
    { kind: "ignoreCommand", config: { logins: ["COPILOT", "robot"] }, builds: 2 },
    { kind: "deploymentEnabled", config: { branches: ["feat"] }, builds: 3 },
  ]);
});

test("one fix pins the machine before the first elastic increase and prices all increases", () => {
  const turbo = { ...enhanced, purchaseType: "turbo", cores: 24 };
  expect(
    fixes([
      build(1, { machine: standard }),
      build(3, { machine: turbo, charge: chargeOf(4) }),
      build(2, { machine: enhanced, charge: chargeOf(5) }),
      build(4, { machine: standard }),
      build(5, { machine: enhanced, charge: chargeOf(1) }),
    ]),
  ).toEqual([
    {
      kind: "buildMachine",
      config: { project: "web", machine: "standard" },
      builds: 3,
      cpuMs: 10,
      microUsd: 1,
    },
  ]);
});

test("PR preset counts each preview once, including agents without logins", () => {
  const suggestions = fixes([
    build(1, { ...branch("feat"), ...author(bot) }),
    build(2, branch("docs")),
    build(3, { source: "v0-web" }),
    build(4, { creator: { type: "app" } }),
    build(5, { ...author(bot), charge: chargeOf(undefined) }),
    build(6, { ...branch("main"), target: "production" }),
    build(7, branch("main")),
    build(8, { ...author(bot), target: "staging" }),
  ]);
  expect(suggestions.map((f) => f.kind)).toEqual([
    "pullRequestOnly",
    "ignoreCommand",
    "deploymentEnabled",
  ]);
  expect(suggestions[0]).toMatchObject({ builds: 4, cpuMs: 240_000, microUsd: 14_000 });
  const [line] = renderFixes(suggestions);
  expect(line).toContain("Deployments > Configuration > Ignored Build Step > Behavior");
  expect(line).toContain("Only build previews for pull requests");
  expect(line).toContain("GitHub/GitLab only");
  expect(line).toContain("addresses up to 4 builds, 4.0 CPU minutes, $0.01");
});

const turbo = { purchaseType: "turbo", cores: 30, machineSelectionType: "fixed" };
test("fixed Turbo reports historical use and advises trying enhanced", () => {
  const suggestions = fixes([
    build(1, { machine: turbo, target: "production", charge: chargeOf(1_800_000) }),
    build(2, { machine: turbo, charge: chargeOf(1_800_000) }),
    build(3, { machine: standard, name: "other" }),
    build(4, { charge: chargeOf(undefined) }),
  ]);
  expect(suggestions).toEqual([
    {
      kind: "buildMachine",
      config: { project: "web", machine: "enhanced", from: "turbo" },
      builds: 2,
      cpuMs: 3_600_000,
      microUsd: 210_000,
    },
  ]);
  const [line] = renderFixes(suggestions);
  expect(line).toContain("Turbo (30 vCPU)");
  expect(line).toContain("enhanced (8 vCPU)");
  expect(line).toContain("builds may take longer");
  expect(line).toContain("2 builds, 60.0 CPU minutes, $0.21");
  expect(line).toContain('"buildMachineSelection":"fixed","buildMachineType":"enhanced"');
});

test("mixed or unconfirmed fixed Turbo and elastic switches do not qualify", () => {
  for (const machine of [
    undefined,
    { ...turbo, machineSelectionType: undefined },
    { ...turbo, machineSelectionType: "elastic" },
    { ...turbo, cores: 8 },
    { ...turbo, purchaseType: "future" },
  ]) {
    expect(fixes([build(1, { machine: turbo }), build(2, { machine })])).toEqual([]);
  }
  expect(
    fixes([
      build(1, { machine: turbo }),
      build(2, { machine: enhanced, charge: chargeOf(undefined) }),
    ]),
  ).toEqual([]);
});

test("fixed Turbo resolves missing IDs and excludes ambiguous evidence", () => {
  const identified = build(1, { projectId: "prj_a", machine: turbo });
  const nameOnly = build(2, { machine: turbo });
  expect(fixes([identified, build(2, { machine: standard })])).toEqual([]);
  expect(fixes([identified, nameOnly])).toMatchObject([
    { kind: "buildMachine", config: { project: "web" }, builds: 2, cpuMs: 120_000 },
  ]);
  const other = build(3, { projectId: "prj_b", machine: turbo });
  expect(fixes([identified, nameOnly, other])).toEqual([]);
  expect(
    fixes([identified, nameOnly, build(3, { machine: enhanced, charge: chargeOf(undefined) })]),
  ).toEqual([]);
});

test("PR preset counts only GitHub and GitLab previews", () => {
  const preview = (i: number, type?: string) => build(i, { gitSource: { type, ref: "main" } });
  const bitbucket = preview(1, "bitbucket");
  expect(fixes([bitbucket])).toMatchObject([{ kind: "deploymentEnabled" }]);
  expect(fixes([bitbucket, preview(2), preview(3, "github"), preview(4, "gitlab")])).toMatchObject([
    { ...prOnly, builds: 2, cpuMs: 120_000 },
    { kind: "deploymentEnabled", builds: 4 },
  ]);
});
