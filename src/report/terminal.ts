import type { Breakdowns, Row } from "../analysis/breakdown.ts";
import type { MachineSwitch, WasteSignal } from "../analysis/signals.ts";
import { PRICE_MICRO_USD_PER_CPU_MINUTE } from "../model/money.ts";
import { formatCpuMinutes, formatDollars, formatInteger } from "./text.ts";

export type Report = {
  /** every counted build, also the ones without billing data */
  builds: number;
  breakdowns: Breakdowns;
  failedOrCanceled: WasteSignal;
  superseded: WasteSignal;
  machineSwitches: readonly MachineSwitch[];
};

const MAX_SWITCHES = 10;
// price is under one dollar: 3,500 micro-dollars is "$0.0035"
const PRICE = `$0.${String(PRICE_MICRO_USD_PER_CPU_MINUTE).padStart(6, "0").replace(/0+$/, "")}`;
const builds = (n: number) => `${formatInteger(n)} ${n === 1 ? "build" : "builds"}`;
// branch and author names come from the API: control characters (terminal escapes) never reach the screen
const clean = (s: string) => s.replace(/\p{Cc}/gu, "?");
const money = (r: Pick<Row, "cpuMs" | "microUsd">) =>
  `${formatCpuMinutes(r.cpuMs)} CPU minutes, ${formatDollars(r.microUsd)}`;
const machine = (m: MachineSwitch["from"]) => `${clean(m.purchaseType)}, ${m.cores} vCPU`;

function table(title: string, rows: readonly Row[], total: Breakdowns["total"]): string[] {
  const lines = [
    ...rows.map((r) => ({ label: r.kind === "key" ? clean(r.label) : r.label, r })),
    { label: "Total", r: total },
  ];
  const width = Math.max(...lines.map((l) => l.label.length));
  return [
    "",
    `By ${title}:`,
    ...lines.map(({ label, r }) => `  ${label.padEnd(width)}  ${money(r)}, ${builds(r.builds)}`),
  ];
}

const signal = (label: string, s: WasteSignal) => `  ${label}: ${builds(s.count)}, ${money(s)}`;

function switchLine(s: MachineSwitch): string {
  const day = new Date(s.at).toISOString().slice(0, 10);
  return `  ${clean(s.project)}, ${day}: ${machine(s.from)} to ${machine(s.to)}${s.elastic ? " (selected by Vercel)" : ""}`;
}

/** The lines after the coverage line. Plain text. */
export function renderReport(report: Report): string {
  const { total, breakdowns } = report.breakdowns;
  if (total.builds === 0)
    return "No billing data was available for these builds, so there is no total or breakdown.\n";
  const shown = report.machineSwitches.slice(0, MAX_SWITCHES);
  const hidden = report.machineSwitches.length - shown.length;
  return `${[
    `Total: ${money(total)} (estimate), ${formatInteger(total.builds)} of ${builds(report.builds)} had billing data.`,
    ...breakdowns.flatMap((b) => table(b.name, b.rows, total)),
    "",
    "Waste signals:",
    signal("Failed or canceled builds", report.failedOrCanceled),
    signal("Superseded preview builds", report.superseded),
    "",
    "Machine switches:",
    ...(shown.length === 0 ? ["  none"] : shown.map(switchLine)),
    ...(hidden > 0 ? [`  ${formatInteger(hidden)} more`] : []),
    "",
    `Costs are estimates at ${PRICE} per CPU minute, before included usage or credits.`,
  ].join("\n")}\n`;
}
