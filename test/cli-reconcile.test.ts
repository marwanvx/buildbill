import { expect, test, vi } from "vitest";
import { API, detailByUid, listOf, run, tempMachine, useMockApi } from "./harness.ts";

vi.mock("../src/analysis/breakdown.ts", async (importOriginal) => {
  const original = await importOriginal<typeof import("../src/analysis/breakdown.ts")>();
  return {
    ...original,
    // real data cannot make the sums differ; this is the failure proof of the guard
    breakdowns: () => {
      throw new original.ReconciliationError("branch", 1, 2);
    },
  };
});

const api = useMockApi();

test("a ReconciliationError exits 1 with one stderr line and prints nothing on stdout", async () => {
  api.use(listOf(["elastic-12-cores"], Date.now()), detailByUid);
  const m = tempMachine({ VERCEL_TOKEN: "t" });
  try {
    const r = await run(["--api", API, "--team", "acme"], m.auth);
    expect(r).toMatchObject({ code: 1, stdout: "" });
    expect(r.stderr.trimEnd().split("\n")).toHaveLength(1);
    expect(r.stderr).toContain("do not add up");
  } finally {
    m.cleanup();
  }
});
