import type { Build } from "../model/build.ts";
import { type CpuMs, type MicroUsd, microUsd, sumCpuMs } from "../model/money.ts";
import { actorKind } from "./actor.ts";
import { text } from "./text.ts";

const TOP_ROWS = 5;

/** Key per breakdown; undefined is the "unavailable" row, never a guess. */
const DIMENSIONS = [
  { name: "branch", key: (b: Build) => text(b.gitSource?.ref) },
  {
    name: "author",
    key: (b: Build) =>
      text(b.attribution?.gitUser?.login) ??
      text(b.creator?.githubLogin) ??
      text(b.creator?.username),
  },
  { name: "actor", key: (b: Build) => actorKind(b) },
  { name: "project", key: (b: Build) => text(b.name) ?? text(b.projectId) },
  {
    name: "target",
    // OpenAPI: null or absent target is a preview deployment; a wrong-typed one is unavailable.
    key: (b: Build) => (b.target === null || b.target === undefined ? "preview" : text(b.target)),
  },
  {
    name: "machine",
    key: (b: Build) => {
      const purchaseType = text(b.machine?.purchaseType);
      const cores = b.machine?.cores;
      if (purchaseType === undefined || typeof cores !== "number" || !Number.isFinite(cores))
        return undefined;
      return `${purchaseType}, ${cores} vCPU`; // as Vercel CLI inspect shows cores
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
  constructor(name: string, rowsCpuMs: number, totalCpuMs: number) {
    super(`${name} breakdown sums to ${rowsCpuMs} CPU ms but the window total is ${totalCpuMs}`);
    this.name = "ReconciliationError";
  }
}

/** Every breakdown must sum, in integer CPU ms, to the window total. */
export function checkReconciliation(name: string, rows: readonly Row[], totalCpuMs: CpuMs): void {
  const sum = sumCpuMs(rows.map((r) => r.cpuMs));
  if (sum !== totalCpuMs) throw new ReconciliationError(name, sum, totalCpuMs);
}

function row(kind: Row["kind"], label: string, builds: number, ms: CpuMs): Row {
  return { kind, label, builds, cpuMs: ms, microUsd: microUsd(ms) };
}

function rowsOf(billed: readonly { ms: CpuMs; key: string | undefined }[]): Row[] {
  const groups = new Map<string | undefined, { builds: number; ms: CpuMs[] }>();
  for (const { ms, key } of billed) {
    const g = groups.get(key) ?? { builds: 0, ms: [] };
    g.builds += 1;
    g.ms.push(ms);
    groups.set(key, g);
  }
  const rows = [...groups].map(([key, g]) =>
    key === undefined
      ? row("unavailable", "unavailable", g.builds, sumCpuMs(g.ms))
      : row("key", key, g.builds, sumCpuMs(g.ms)),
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
  const billed = builds.flatMap((b) =>
    b.charge.kind === "billed" ? [{ build: b, ms: b.charge.cpuMs }] : [],
  );
  const totalMs = sumCpuMs(billed.map((x) => x.ms));
  const result = DIMENSIONS.map(({ name, key }) => {
    const rows = rowsOf(billed.map(({ build, ms }) => ({ ms, key: key(build) })));
    checkReconciliation(name, rows, totalMs);
    return { name, rows };
  });
  return {
    total: { builds: billed.length, cpuMs: totalMs, microUsd: microUsd(totalMs) },
    breakdowns: result,
  };
}
