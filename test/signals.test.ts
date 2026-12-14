import { expect, test } from "vitest";
import { failedOrCanceled, superseded } from "../src/analysis/signals.ts";
import { type Build, chargeOf } from "../src/model/build.ts";

const MIN = 60_000;
type Spec = Partial<Build> & { uid: string; createdAt: number };
const build = (s: Spec & { cpu?: number }): Build => {
  const { cpu, ...rest } = s;
  return {
    name: "web",
    projectId: "prj_1",
    target: null,
    gitSource: { ref: "feat" },
    charge: chargeOf(cpu),
    ...rest,
  };
};

test("Canceled build still billed", () => {
  const r = failedOrCanceled([
    build({ uid: "a", createdAt: 0, cpu: 60_000, readyState: "CANCELED" }),
    build({ uid: "b", createdAt: 1, cpu: 60_000, readyState: "READY" }),
    build({ uid: "c", createdAt: 2, readyState: "ERROR" }), // unbilled: not counted
  ]);
  expect(r).toEqual({ count: 1, cpuMs: 60_000, microUsd: 3_500, uids: ["a"] });
});

test("failed and canceled sum CPU before pricing", () => {
  const r = failedOrCanceled([
    build({ uid: "a", createdAt: 0, cpu: 5, readyState: "ERROR" }),
    build({ uid: "b", createdAt: 1, cpu: 4, readyState: "CANCELED" }),
  ]);
  expect(r).toMatchObject({ count: 2, cpuMs: 9, microUsd: 1 }); // 9 ms rounds up to 1; 5 and 4 alone would give 0
});

test("Agent pushes twice", () => {
  const a = build({ uid: "A", createdAt: 0, ready: 10 * MIN, cpu: 60_000 });
  const b = build({ uid: "B", createdAt: 5 * MIN, ready: 12 * MIN, cpu: 120_000 });
  expect(superseded([b, a])).toEqual({ count: 1, cpuMs: 60_000, microUsd: 3_500, uids: ["A"] });
});

test("Production is never superseded", () => {
  const a = build({ uid: "A", createdAt: 0, ready: 10 * MIN, cpu: 1, target: "production" });
  const b = build({ uid: "B", createdAt: 5 * MIN, ready: 12 * MIN, cpu: 1, target: "production" });
  expect(superseded([a, b]).count).toBe(0);
});

test("a build without ready is never superseded", () => {
  const a = build({ uid: "A", createdAt: 0, cpu: 1 });
  const b = build({ uid: "B", createdAt: 5 * MIN, cpu: 1 });
  expect(superseded([a, b]).count).toBe(0);
});

test("an unbilled newer build still supersedes; an unbilled older one is not counted", () => {
  const a = build({ uid: "A", createdAt: 0, ready: 10 * MIN, cpu: 1 });
  const unbilled = build({ uid: "B", createdAt: 5 * MIN });
  expect(superseded([a, unbilled]).uids).toEqual(["A"]);
  const olderUnbilled = build({ uid: "C", createdAt: 0, ready: 10 * MIN });
  expect(superseded([olderUnbilled, build({ uid: "D", createdAt: 5 * MIN, cpu: 1 })]).count).toBe(
    0,
  );
});

test("missing branch, other branch, other project and newer-after-ready do not supersede", () => {
  const a = build({ uid: "A", createdAt: 0, ready: 10 * MIN, cpu: 1 });
  expect(
    superseded([a, build({ uid: "B", createdAt: MIN, gitSource: { ref: "other" } })]).count,
  ).toBe(0);
  expect(superseded([a, build({ uid: "B", createdAt: MIN, projectId: "prj_2" })]).count).toBe(0);
  expect(superseded([a, build({ uid: "B", createdAt: 10 * MIN })]).count).toBe(0); // ready is exclusive
  const noBranch = { ...a, gitSource: undefined };
  expect(
    superseded([noBranch, { ...build({ uid: "B", createdAt: MIN }), gitSource: undefined }]).count,
  ).toBe(0);
});

test("project falls back to name when projectId is missing", () => {
  const a = build({ uid: "A", createdAt: 0, ready: 10 * MIN, cpu: 1, projectId: undefined });
  const b = build({ uid: "B", createdAt: MIN, projectId: undefined });
  expect(superseded([a, b]).uids).toEqual(["A"]);
});

test("a tie on createdAt is not a supersede", () => {
  const a = build({ uid: "A", createdAt: MIN, ready: 10 * MIN, cpu: 1 });
  const b = build({ uid: "B", createdAt: MIN, ready: 10 * MIN, cpu: 1 });
  expect(superseded([a, b]).count).toBe(0);
});

test("a chain of pushes supersedes all but the last", () => {
  const mk = (uid: string, t: number) =>
    build({ uid, createdAt: t * MIN, ready: (t + 4) * MIN, cpu: 1 });
  expect(superseded([mk("3", 6), mk("1", 0), mk("2", 3)]).uids).toEqual(["1", "2"]);
});
