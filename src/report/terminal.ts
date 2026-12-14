import { styleText } from "node:util";
import type { Breakdowns, Row } from "../analysis/breakdown.ts";
import type { MachineSwitch, WasteSignal } from "../analysis/signals.ts";
import { machineLabel } from "../model/build.ts";
import { microUsd, sumCpuMs } from "../model/money.ts";
import { renderFixes } from "./fixes.ts";
import type { Report } from "./report.ts";
import { count, formatCpuMinutes, formatDollars, formatInteger, utcDay } from "./text.ts";

const TOP_ROWS = 5;
const MAX_SWITCHES = 10;
const builds = (n: number) => count(n, "build", "builds");
// branch and author names come from the API: control characters (terminal escapes) never reach the screen
const clean = (s: string) => s.replace(/\p{Cc}/gu, "?");
const money = (r: Pick<Row, "cpuMs" | "microUsd">) =>
  `${formatCpuMinutes(r.cpuMs)} CPU minutes, ${formatDollars(r.microUsd)}`;

function table(rows: readonly Row[], total: Breakdowns["total"]): string[] {
  const lines: { label: string; r: Breakdowns["total"] }[] = rows
    .slice(0, TOP_ROWS)
    .map((r) => ({ label: clean(r.label), r }));
  if (rows.length > TOP_ROWS) {
    const rest = rows.slice(TOP_ROWS);
    const cpuMs = sumCpuMs(rest.map((r) => r.cpuMs));
    lines.push({
      label: `${rest.length} more`,
      r: { builds: rest.reduce((n, r) => n + r.builds, 0), cpuMs, microUsd: microUsd(cpuMs) },
    });
  }
  lines.push({ label: "Total", r: total });
  const width = Math.max(...lines.map((l) => l.label.length));
  return lines.map(({ label, r }) => `  ${label.padEnd(width)}  ${money(r)}, ${builds(r.builds)}`);
}

const signal = (label: string, s: WasteSignal) => `  ${label}: ${builds(s.count)}, ${money(s)}`;

function switchLine(s: MachineSwitch): string {
  const day = utcDay(s.at);
  return `  ${clean(s.project)}, ${day}: ${clean(machineLabel(s.from))} to ${clean(machineLabel(s.to))}${s.elastic ? " (selected by Vercel)" : ""}`;
}

export function renderReport(report: Report, color = false): string {
  const { total, breakdowns, coverage, window, price } = report;
  const scope =
    report.scope === undefined ? "your personal account" : `team ${clean(report.scope)}`;
  const days = `${utcDay(window.sinceMs)} to ${utcDay(window.untilMs)} (UTC)`;
  const header = `buildbill ${report.version} (beta): ${scope}, ${days}\n`;
  const unreadable =
    coverage.unreadable > 0
      ? `, ${count(coverage.unreadable, "list entry", "list entries")} unreadable`
      : "";
  if (coverage.total === 0) return `${header}No deployments found${unreadable}.\n`;
  const prefix = `${header}${count(coverage.total, "deployment", "deployments")}; ${formatInteger(coverage.withBilling)} had billing data, ${formatInteger(coverage.unavailable)} unavailable${unreadable}.\n`;
  if (total.builds === 0)
    return `${prefix}No billing data was available for these builds, so there is no total or breakdown.\n`;
  const rate = `$0.${String(price.microUsdPerCpuMinute).padStart(6, "0").replace(/0+$/, "")}`;
  const shown = report.machineSwitches.slice(0, MAX_SWITCHES);
  const hidden = report.machineSwitches.length - shown.length;
  const heading = (text: string) =>
    color ? styleText("cyan", text, { validateStream: false }) : text;
  return `${prefix}${[
    heading(
      `Total: ${money(total)} (estimate), ${formatInteger(total.builds)} of ${builds(coverage.total)} had billing data.`,
    ),
    "",
    heading("Fixes:"),
    ...renderFixes(report.fixes),
    ...breakdowns.flatMap((b) => ["", heading(`By ${b.name}:`), ...table(b.rows, total)]),
    "",
    heading("Waste signals:"),
    signal("Failed or canceled builds", report.failedOrCanceled),
    signal("Superseded preview builds", report.superseded),
    "",
    heading("Machine switches:"),
    ...(shown.length === 0 ? ["  none"] : shown.map(switchLine)),
    ...(hidden > 0 ? [`  ${formatInteger(hidden)} more`] : []),
    "",
    `Costs are estimates at ${rate} per CPU minute, before included usage or credits.`,
  ].join("\n")}\n`;
}
