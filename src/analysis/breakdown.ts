import { type Build, isBilled, machineLabel } from "../model/build.ts";
import { type CpuMs, type MicroUsd, microUsd, sumCpuMs } from "../model/money.ts";
import { actorKind } from "./actor.ts";
import { attributeText } from "./attributes.ts";
import { addToGroup } from "./group.ts";

const TOP_ROWS = 5;

/** Key per breakdown; undefined is the "unavailable" row, never a guess. */
const DIMENSIONS = [
  { name: "branch", key: (b: Build) => attributeText(b.gitSource?.ref) },
  {
    name: "author",
    key: (b: Build) =>
      attributeText(b.attribution?.gitUser?.login) ??
      attributeText(b.creator?.githubLogin) ??
      attributeText(b.creator?.username),
  },
  { name: "actor", key: (b: Build) => actorKind(b) },
  { name: "project", key: (b: Build) => attributeText(b.name) ?? attributeText(b.projectId) },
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

export type Row = {
  kind: "key" | "unavailable" | "more";
  label: string;
  builds: number;
  cpuMs: CpuMs;
  /** Price of this row's CPU sum, never a sum of rounded per-build money. */
  microUsd: MicroUsd;
};

type Breakdown = { name: BreakdownName; rows: Row[] };
export type Breakdowns = {
  total: Pick<Row, "builds" | "cpuMs" | "microUsd">;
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

function row(kind: Row["kind"], label: string, builds: number, ms: CpuMs): Row {
  return { kind, label, builds, cpuMs: ms, microUsd: microUsd(ms) };
}

function rowsOf(billed: readonly { ms: CpuMs; key: string | undefined }[]): Row[] {
  const groups = new Map<string | undefined, CpuMs[]>();
  for (const { ms, key } of billed) addToGroup(groups, key, ms);
  const rows = [...groups].map(([key, values]) =>
    row(
      key === undefined ? "unavailable" : "key",
      key ?? "unavailable",
      values.length,
      sumCpuMs(values),
    ),
  );
  rows.sort((a, b) => b.cpuMs - a.cpuMs || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0));
  if (rows.length <= TOP_ROWS) return rows;
  const rest = rows.slice(TOP_ROWS);
  return [
    ...rows.slice(0, TOP_ROWS),
    row(
      "more",
      `${rest.length} more`,
      rest.reduce((n, r) => n + r.builds, 0),
      sumCpuMs(rest.map((r) => r.cpuMs)),
    ),
  ];
}

/** The six breakdowns over billed builds only; unavailable charges add nothing (the coverage line reports them). */
export function breakdowns(builds: readonly Build[]): Breakdowns {
  const billed = builds.filter(isBilled);
  const totalMs = sumCpuMs(billed.map((b) => b.charge.cpuMs));
  const result = DIMENSIONS.map(({ name, key }) => {
    const rows = rowsOf(billed.map((b) => ({ ms: b.charge.cpuMs, key: key(b) })));
    checkReconciliation(name, rows, totalMs);
    return { name, rows };
  });
  return {
    total: { builds: billed.length, cpuMs: totalMs, microUsd: microUsd(totalMs) },
    breakdowns: result,
  };
}
