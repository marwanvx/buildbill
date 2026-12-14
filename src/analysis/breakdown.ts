import { type Build, isBilled, machineLabel } from "../model/build.ts";
import { type CpuMs, type MicroUsd, microUsd, sumCpuMs } from "../model/money.ts";
import { actorKind } from "./actor.ts";
import { attributeText, branchLabel, projectLabels } from "./attributes.ts";
import { addToGroup } from "./group.ts";

/** Key per breakdown; undefined is the "unavailable" row, never a guess. */
const DIMENSIONS = [
  {
    name: "branch",
    key: (b: Build, project: string | undefined) => {
      const ref = attributeText(b.gitSource?.ref);
      return ref === undefined ? undefined : branchLabel(project, ref);
    },
  },
  {
    name: "author",
    key: (b: Build) =>
      attributeText(b.attribution?.gitUser?.login) ??
      attributeText(b.creator?.githubLogin) ??
      attributeText(b.creator?.username),
  },
  { name: "actor", key: (b: Build) => actorKind(b) },
  { name: "project", key: (_b: Build, project: string | undefined) => project },
  {
    name: "target",
    // OpenAPI: null or absent target is a preview deployment; a wrong-typed one is unavailable.
    key: (b: Build) =>
      b.target === null || b.target === undefined ? "preview" : attributeText(b.target),
  },
  {
    name: "machine",
    key: (b: Build) => {
      const purchaseType = attributeText(b.machine?.purchaseType);
      const cores = b.machine?.cores;
      if (purchaseType === undefined || typeof cores !== "number" || !Number.isFinite(cores))
        return undefined;
      return machineLabel({ purchaseType, cores });
    },
  },
] as const;

export type BreakdownName = (typeof DIMENSIONS)[number]["name"];

export type BuildTotal = {
  builds: number;
  cpuMs: CpuMs;
  /** Price of the CPU sum, never a sum of rounded per-build money. */
  microUsd: MicroUsd;
};

export type Row = BuildTotal & {
  kind: "key" | "unavailable";
  label: string;
  missingProject?: true;
};

type Breakdown = { name: BreakdownName; rows: Row[] };
type Breakdowns = {
  total: BuildTotal;
  breakdowns: Breakdown[];
};

export class ReconciliationError extends Error {
  constructor(name: BreakdownName, rowsCpuMs: number, totalCpuMs: number) {
    super(`${name} breakdown sums to ${rowsCpuMs} CPU ms but the window total is ${totalCpuMs}`);
    this.name = "ReconciliationError";
  }
}

/** Every breakdown must sum, in integer CPU ms, to the window total. */
export function checkReconciliation(
  name: BreakdownName,
  rows: readonly Row[],
  totalCpuMs: CpuMs,
): void {
  const sum = sumCpuMs(rows.map((r) => r.cpuMs));
  if (sum !== totalCpuMs) throw new ReconciliationError(name, sum, totalCpuMs);
}

export function totalOf(values: readonly CpuMs[], builds = values.length): BuildTotal {
  const cpuMs = sumCpuMs(values);
  return { builds, cpuMs, microUsd: microUsd(cpuMs) };
}

export function totalRows(rows: readonly Row[]): BuildTotal {
  return totalOf(
    rows.map((r) => r.cpuMs),
    rows.reduce((n, r) => n + r.builds, 0),
  );
}

function byCostThenLabel(a: Row, b: Row) {
  return b.cpuMs - a.cpuMs || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0);
}

export function rowsOf(billed: readonly { ms: CpuMs; key: string | undefined }[]): Row[] {
  const groups = new Map<string | undefined, CpuMs[]>();
  for (const { ms, key } of billed) addToGroup(groups, key, ms);
  const rows = [...groups].map(
    ([key, values]): Row => ({
      kind: key === undefined ? "unavailable" : "key",
      label: key ?? "unavailable",
      ...totalOf(values),
    }),
  );
  rows.sort(byCostThenLabel);
  return rows;
}

/** The six breakdowns over billed builds only; unavailable charges add nothing (the coverage line reports them). */
export function breakdowns(
  builds: readonly Build[],
  { projectLabel } = projectLabels(builds),
): Breakdowns {
  const billed = builds.filter(isBilled);
  const total = totalOf(billed.map((b) => b.charge.cpuMs));
  const result = DIMENSIONS.map(({ name, key }) => {
    const missing: { ms: CpuMs; key: string }[] = [];
    const values = [];
    for (const b of billed) {
      const project = projectLabel(b);
      const label = key(b, project);
      const ms = b.charge.cpuMs;
      if (name === "branch" && project === undefined && label !== undefined)
        missing.push({ ms, key: label });
      else values.push({ ms, key: label });
    }
    const rows = rowsOf(values);
    if (missing.length) {
      for (const row of rowsOf(missing)) rows.push({ ...row, missingProject: true });
      rows.sort(byCostThenLabel);
    }
    checkReconciliation(name, rows, total.cpuMs);
    return { name, rows };
  });
  return {
    total,
    breakdowns: result,
  };
}
