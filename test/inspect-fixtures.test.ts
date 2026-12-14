import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { isRecord } from "./harness.ts";

const dir = new URL("./fixtures/inspect/", import.meta.url);
const manifest: unknown = JSON.parse(
  readFileSync(new URL("../tools/oracle/manifest.json", import.meta.url), "utf8"),
);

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

// CPU ms is the server's duration.cpuTimeForBilling, "unavailable" when absent (Vercel CLI inspect: formatCpuMinutes).
function cpuMs(body: unknown): number | "unavailable" {
  return num(at(body, "duration", "cpuTimeForBilling")) ?? "unavailable";
}

const cases = [
  { name: "elastic-12-cores", expected: 720_000 },
  { name: "refreshed-4-cores", expected: 240_000 },
  { name: "machine-turbo-30-cores", expected: "unavailable" },
  { name: "server-cpu-value-only", expected: 120_000 },
  { name: "seconds-no-billing", expected: "unavailable" },
  { name: "partial-duration", expected: "unavailable" },
  { name: "running-no-cores", expected: "unavailable" },
  { name: "git-github-production", expected: 720_000 },
  { name: "cursor-origin-preview", expected: 480_000 },
  { name: "v0-web-no-billing", expected: "unavailable" },
  { name: "cli-staging-minimal", expected: "unavailable" },
];

test("every fixture file is covered by a case", () => {
  const files = readdirSync(dir).map((f) => f.replace(/\.json$/, ""));
  expect(files.sort()).toEqual(cases.map((c) => c.name).sort());
});

describe.each(cases)("fixture $name", ({ name, expected }) => {
  const { source, body } = load(name);

  test("names a manifest entry and a test in its source", () => {
    const [entry, testName] = String(source).split("#");
    const names = isRecord(manifest) && Array.isArray(manifest.entries) ? manifest.entries : [];
    expect(names.map((e) => at(e, "name"))).toContain(entry);
    expect(testName).toBeTruthy();
  });

  test("CPU ms equals the value the CLI test asserts", () => {
    expect(cpuMs(body)).toBe(expected);
  });

  test("missing cpuTimeForBilling is unavailable, never derived", () => {
    const { duration: _dropped, ...withoutDuration } = isRecord(body) ? body : {};
    expect(cpuMs(withoutDuration)).toBe("unavailable");
  });
});

// Identity from the manifest entry "reference:changelog-billable-duration": CPU minutes = billable minutes x vCPUs.
test.each(["elastic-12-cores", "refreshed-4-cores"])(
  "golden %s: cpuTimeForBilling === timeForBilling x cores",
  (name) => {
    const { body } = load(name);
    const timeForBilling = num(at(body, "duration", "timeForBilling"));
    const cores = num(at(body, "resourceConfig", "buildMachine", "cores"));
    expect(timeForBilling).toBeDefined();
    expect(cores).toBeDefined();
    expect(cpuMs(body)).toBe((timeForBilling ?? 0) * (cores ?? 0));
  },
);

test("golden: 60,000 ms x 12 cores = 720,000 CPU ms = 12 CPU minutes", () => {
  const { body } = load("elastic-12-cores");
  expect(num(at(body, "duration", "timeForBilling"))).toBe(60_000);
  expect(num(at(body, "resourceConfig", "buildMachine", "cores"))).toBe(12);
  expect(cpuMs(body)).toBe(720_000);
  expect(720_000 / 60_000).toBe(12);
});
