import fc from "fast-check";
import { describe, expect, test } from "vitest";
import {
  type BreakdownName,
  breakdowns,
  checkReconciliation,
  ReconciliationError,
} from "../src/analysis/breakdown.ts";
import type { Build } from "../src/model/build.ts";
import { cpuMs, microUsd } from "../src/model/money.ts";
import { reportOf } from "../src/report/report.ts";
import { renderReport } from "../src/report/terminal.ts";

const context = {
  version: "0.1.0",
  scope: "acme",
  window: { sinceMs: 0, untilMs: 86_399_999 },
  unreadable: 0,
};

let n = 0;
function billed(ms: number, over: Partial<Build> = {}): Build {
  n += 1;
  return { uid: `dpl_${n}`, createdAt: n, charge: { kind: "billed", cpuMs: cpuMs(ms) }, ...over };
}
const named = (r: ReturnType<typeof breakdowns>, name: BreakdownName) => {
  const found = r.breakdowns.find((b) => b.name === name);
  if (found === undefined) throw new Error(`no ${name} breakdown`);
  return found.rows;
};

describe("breakdowns", () => {
  test("Branch breakdown: a build without gitSource goes to the unavailable row", () => {
    const r = breakdowns([
      billed(60_000, { gitSource: { ref: "main" } }),
      billed(30_000, { gitSource: { type: "github", ref: "main" } }),
      billed(10_000),
    ]);
    expect(named(r, "branch")).toEqual([
      {
        kind: "key",
        label: "unavailable/main",
        missingProject: true,
        builds: 2,
        cpuMs: 90_000,
        microUsd: 5_250,
      },
      { kind: "unavailable", label: "unavailable", builds: 1, cpuMs: 10_000, microUsd: 583 },
    ]);
    expect(r.total).toEqual({ builds: 3, cpuMs: 100_000, microUsd: 5_833 });
  });

  test("shared refs stay separate by project name, falling back to ID then unavailable", () => {
    const gitSource = { ref: "main" };
    const r = breakdowns([
      billed(4, { name: "web", projectId: "prj_1", gitSource }),
      billed(3, { name: "docs", gitSource }),
      billed(2, { name: "", projectId: "prj_3", gitSource }),
      billed(1, { gitSource }),
    ]);
    expect(named(r, "branch").map(({ label, cpuMs }) => [label, cpuMs])).toEqual([
      ["web/main", 4],
      ["docs/main", 3],
      ["prj_3/main", 2],
      ["unavailable/main", 1],
    ]);
  });

  test("Six breakdowns: project web with null target, price from the row's CPU sum", () => {
    const r = breakdowns([
      billed(1_000, {
        name: "web",
        target: null,
        gitSource: { ref: "main" },
        attribution: { gitUser: { login: "octocat", type: "User" } },
        machine: { purchaseType: "turbo", cores: 30 },
      }),
      billed(1_000, { name: "web", target: "production", creator: { username: "zed" } }),
      billed(1_000, { projectId: "prj_1", creator: { githubLogin: "gh", username: "zed" } }),
    ]);
    expect(r.breakdowns.map((b) => b.name)).toEqual([
      "branch",
      "author",
      "actor",
      "project",
      "target",
      "machine",
    ]);
    expect(named(r, "project").map((x) => [x.label, x.builds])).toEqual([
      ["web", 2],
      ["prj_1", 1],
    ]);
    expect(named(r, "target").map((x) => x.label)).toEqual(["preview", "production"]);
    expect(named(r, "author").map((x) => x.label)).toEqual(["gh", "octocat", "zed"]);
    expect(named(r, "machine").map((x) => x.label)).toEqual(["unavailable", "turbo, 30 vCPU"]);
    expect(named(r, "actor").map((x) => x.label)).toEqual(["unknown", "human"]);
    for (const b of r.breakdowns)
      for (const x of b.rows) expect(x.microUsd).toBe(microUsd(x.cpuMs));
  });

  test("row money is the price of the CPU sum, not a sum of rounded money", () => {
    const r = breakdowns(Array.from({ length: 10 }, () => billed(9, { name: "web" })));
    expect(microUsd(cpuMs(9))).toBe(1); // each build alone rounds to 1
    expect(named(r, "project")[0]?.microUsd).toBe(microUsd(cpuMs(90))); // 5, not 10
  });

  test("unavailable charges add nothing", () => {
    const r = breakdowns([
      billed(60_000, { name: "web" }),
      { uid: "dpl_x", createdAt: 1, name: "ghost", charge: { kind: "unavailable" } },
    ]);
    expect(r.total.builds).toBe(1);
    expect(named(r, "project").map((x) => x.label)).toEqual(["web"]);
  });

  test("an empty window has empty breakdowns and a zero total", () => {
    const r = breakdowns([]);
    expect(r.total).toEqual({ builds: 0, cpuMs: 0, microUsd: 0 });
    for (const b of r.breakdowns) expect(b.rows).toEqual([]);
  });

  test("machine needs both purchaseType and cores", () => {
    const r = breakdowns([
      billed(1, { machine: { purchaseType: "turbo" } }),
      billed(1, { machine: { cores: 4 } }),
    ]);
    expect(named(r, "machine")).toHaveLength(1);
    expect(named(r, "machine")[0]?.label).toBe("unavailable");
  });
});

describe("report", () => {
  test("only the terminal collapses rows after the top five, ties by name", () => {
    const refs: [string, number][] = [
      ["b", 10],
      ["a", 10],
      ["c", 50],
      ["d", 40],
      ["e", 30],
      ["f", 20],
      ["g", 5],
      ["h", 5],
    ];
    const r = reportOf({
      ...context,
      builds: refs.map(([ref, minutes]) =>
        billed(minutes * 60_000, { name: "web", gitSource: { ref } }),
      ),
    });
    const output = renderReport(r);
    expect(output).toContain("  3 more  20.0 CPU minutes, $0.07, 3 builds");
    const branch = output.split("By branch:\n")[1]?.split("\n\n")[0];
    expect(branch?.split("\n").map((line) => line.trim().split("  ")[0])).toEqual([
      "web/c",
      "web/d",
      "web/e",
      "web/f",
      "web/a",
      "3 more",
      "Total",
    ]);
    const rows = named(r, "branch");
    expect(rows.map((x) => x.label)).toEqual(
      ["c", "d", "e", "f", "a", "b", "g", "h"].map((ref) => `web/${ref}`),
    );
    expect(rows.reduce((s, x) => s + x.cpuMs, 0)).toBe(r.total.cpuMs);
  });

  test("exactly six rows print as 5 plus '1 more'", () => {
    const r = reportOf({
      ...context,
      builds: ["a", "b", "c", "d", "e", "f"].map((ref) => billed(1, { gitSource: { ref } })),
    });
    expect(renderReport(r)).toMatch(/ {2}1 more +0\.0 CPU minutes, \$0\.00, 1 build/);
  });
});

describe("reconciliation", () => {
  test("a forced mismatch throws ReconciliationError", () => {
    const rows = breakdowns([billed(10, { name: "web" })]).breakdowns[0]?.rows ?? [];
    expect(() => checkReconciliation("branch", rows, cpuMs(11))).toThrow(ReconciliationError);
    expect(() => checkReconciliation("branch", rows, cpuMs(10))).not.toThrow();
  });

  const text = fc.option(
    fc.oneof(fc.constantFrom("main", "", "__proto__", "dependabot[bot]", "v0"), fc.string()),
    {
      nil: undefined,
    },
  );
  // JSON.parse is typed any: it injects wrong-typed values (numbers, arrays, null, nested junk) into typed fields.
  const junk = fc.jsonValue().map((v) => JSON.parse(JSON.stringify(v)));
  const field = (good: fc.Arbitrary<unknown>) => fc.oneof(good, junk);
  const build = fc
    .record({
      ms: fc.oneof(fc.nat({ max: 10_000_000 }), fc.constant(undefined)),
      name: field(text),
      projectId: field(text),
      target: field(
        fc.option(fc.constantFrom("production", "preview", "staging"), { nil: undefined }),
      ),
      source: field(text),
      creator: field(
        fc.record({ type: field(text), username: field(text), githubLogin: field(text) }),
      ),
      attribution: field(
        fc.record({ gitUser: field(fc.record({ login: field(text), type: field(text) })) }),
      ),
      gitSource: field(fc.record({ type: field(text), ref: field(text) })),
      machine: field(
        fc.record({ purchaseType: field(text), cores: field(fc.oneof(fc.nat(64), fc.double())) }),
      ),
    })
    .map(
      ({ ms, ...rest }): Build => ({
        uid: "dpl",
        createdAt: 0,
        ...rest,
        charge: ms === undefined ? { kind: "unavailable" } : { kind: "billed", cpuMs: cpuMs(ms) },
      }),
    );

  test("property: random, missing and wrong-typed attributes: all six breakdowns sum to the total", () => {
    fc.assert(
      fc.property(fc.array(build, { maxLength: 40 }), (builds) => {
        const r = breakdowns(builds);
        expect(r.breakdowns).toHaveLength(6);
        for (const b of r.breakdowns) {
          expect(b.rows.length).toBeLessThanOrEqual(r.total.builds);
          expect(b.rows.reduce((s, x) => s + x.cpuMs, 0)).toBe(r.total.cpuMs);
          expect(b.rows.reduce((s, x) => s + x.builds, 0)).toBe(r.total.builds);
        }
      }),
      { numRuns: 300 },
    );
  });
});
