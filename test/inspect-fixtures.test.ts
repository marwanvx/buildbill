import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { cpuMs } from "../src/billing/cpu.ts";

const dir = new URL("./fixtures/inspect/", import.meta.url);
const manifest: unknown = JSON.parse(
  readFileSync(new URL("../tools/oracle/manifest.json", import.meta.url), "utf8"),
);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function at(value: unknown, ...path: string[]): unknown {
  let current = value;
  for (const key of path) {
    if (!isRecord(current)) return undefined;
    current = current[key];
  }
  return current;
}

function num(value: unknown): number | undefined {
  return typeof value === "number" ? value : undefined;
}

function load(name: string) {
  const wrapper: unknown = JSON.parse(readFileSync(new URL(`${name}.json`, dir), "utf8"));
  return { source: at(wrapper, "source"), body: at(wrapper, "body") };
}

// cliCpuMs is the cpuTimeForBilling the CLI test asserts (the server value); ours is what cpuMs() derives.
const cases = [
  { name: "elastic-12-cores", cliCpuMs: 720_000, ours: 720_000 },
  { name: "refreshed-4-cores", cliCpuMs: 240_000, ours: 240_000 },
  { name: "machine-turbo-30-cores", cliCpuMs: undefined, ours: undefined },
  { name: "server-cpu-value-only", cliCpuMs: 120_000, ours: undefined },
  { name: "seconds-no-billing", cliCpuMs: undefined, ours: undefined },
  { name: "partial-duration", cliCpuMs: undefined, ours: undefined },
  { name: "running-no-cores", cliCpuMs: undefined, ours: undefined },
];

test("every fixture file is covered by a case", () => {
  const files = readdirSync(dir).map((f) => f.replace(/\.json$/, ""));
  expect(files.sort()).toEqual(cases.map((c) => c.name).sort());
});

describe.each(cases)("fixture $name", ({ name, cliCpuMs, ours }) => {
  const { source, body } = load(name);
  const timeForBillingMs = num(at(body, "duration", "timeForBilling"));
  const cores = num(at(body, "resourceConfig", "buildMachine", "cores"));

  test("names a manifest entry and a test in its source", () => {
    const [entry, testName] = String(source).split("#");
    const names = isRecord(manifest) && Array.isArray(manifest.entries) ? manifest.entries : [];
    expect(names.map((e) => at(e, "name"))).toContain(entry);
    expect(testName).toBeTruthy();
  });

  test("the CLI test's server cpuTimeForBilling is kept as ported", () => {
    expect(num(at(body, "duration", "cpuTimeForBilling"))).toBe(cliCpuMs);
  });

  test("cpuMs is derived only from timeForBilling x cores, else unavailable", () => {
    const result = cpuMs({ timeForBillingMs, cores });
    expect(result).toEqual(
      ours === undefined ? { kind: "unavailable" } : { kind: "cpu-ms", cpuMs: ours },
    );
  });
});

test("golden: 60,000 ms x 12 cores = 720,000 CPU ms = 12 CPU minutes", () => {
  const result = cpuMs({ timeForBillingMs: 60_000, cores: 12 });
  expect(result).toEqual({ kind: "cpu-ms", cpuMs: 720_000 });
  expect(720_000 / 60_000).toBe(12);
});

test.each([
  { timeForBillingMs: undefined, cores: 12 },
  { timeForBillingMs: 60_000, cores: undefined },
  { timeForBillingMs: -1, cores: 12 },
  { timeForBillingMs: 0.5, cores: 12 },
  { timeForBillingMs: Number.NaN, cores: 12 },
  { timeForBillingMs: Number.MAX_SAFE_INTEGER, cores: 2 },
])("bad input yields unavailable: %j", (input) => {
  expect(cpuMs(input)).toEqual({ kind: "unavailable" });
});
