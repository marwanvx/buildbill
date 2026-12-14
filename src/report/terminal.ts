import { styleText } from "node:util";
import { type BuildTotal, type Row, totalRows } from "../analysis/breakdown.ts";
import type { MachineSwitch, WasteSignal } from "../analysis/signals.ts";
import { machineLabel } from "../model/build.ts";
import { pacificDay, RETENTION_DAYS } from "../model/window.ts";
import { renderFixes } from "./fixes.ts";
import type { Report } from "./report.ts";
import {
  count,
  formatBuilds,
  formatCost,
  formatCoverage,
  formatCpuMinutes,
  formatInteger,
  formatWindow,
} from "./text.ts";

const TOP_ROWS = 5;
const MAX_SWITCHES = 10;
// branch and author names come from the API: control and format characters never reach the screen
export const clean = (s: string) => s.replace(/[\p{Cc}\p{Cf}]/gu, "?");

function table(rows: readonly Row[], total: BuildTotal): string[] {
  const lines: { label: string; r: BuildTotal }[] = rows
    .slice(0, TOP_ROWS)
    .map((r) => ({ label: clean(r.label), r }));
  if (rows.length > TOP_ROWS) {
    const rest = rows.slice(TOP_ROWS);
    lines.push({ label: `${rest.length} more`, r: totalRows(rest) });
  }
  lines.push({ label: "Total", r: total });
  const width = Math.max(...lines.map((l) => l.label.length));
  return lines.map(
    ({ label, r }) => `  ${label.padEnd(width)}  ${formatCost(r)}, ${formatBuilds(r.builds)}`,
  );
}

const signal = (label: string, s: WasteSignal) =>
  `  ${label}: ${formatBuilds(s.count)}, ${formatCost(s)}`;

function switchLine(s: MachineSwitch): string {
  const day = pacificDay(s.at);
  return `  ${clean(s.project)}, ${day}: ${clean(machineLabel(s.from))} to ${clean(machineLabel(s.to))}${s.elastic ? " (selected by Vercel)" : ""}`;
}

export function renderReport(report: Report, color = false, redacted = false): string {
  const { total, breakdowns, coverage, window, price } = report;
  const scope =
    report.scope === undefined
      ? "your personal account"
      : redacted
        ? "a team"
        : `team ${clean(report.scope)}`;
  const note = report.retentionRisk
    ? `New Pro teams keep ${RETENTION_DAYS} days of deployments by default, so older builds may be missing.\n`
    : "";
  const header = `buildbill ${report.version} (beta): ${scope}, ${formatWindow(window)}\n${note}`;
  const unreadable =
    coverage.unreadable > 0
      ? `, ${count(coverage.unreadable, "list entry", "list entries")} unreadable`
      : "";
  if (coverage.total === 0) return `${header}No deployments found${unreadable}.\n`;
  const parts = [
    coverage.withBilling && `${formatInteger(coverage.withBilling)} had billing data`,
    coverage.unavailable && `${formatInteger(coverage.unavailable)} without billing data`,
    coverage.failed && `${formatInteger(coverage.failed)} failed to load`,
  ].filter(Boolean);
  const prefix = `${header}${count(coverage.total, "deployment", "deployments")}; ${parts.join(", ")}${unreadable}.\n`;
  if (total.builds === 0)
    return `${prefix}No billing data was available for these builds, so there is no total or breakdown.\n`;
  const peak = report.days.reduce((best, day) => (day.cpuMs > best.cpuMs ? day : best));
  const rate = `$0.${String(price.microUsdPerCpuMinute).padStart(6, "0").replace(/0+$/, "")}`;
  const shown = report.machineSwitches.slice(0, MAX_SWITCHES);
  const hidden = report.machineSwitches.length - shown.length;
  const heading = (text: string) =>
    color ? styleText("cyan", text, { validateStream: false }) : text;
  return `${prefix}${[
    heading(`Total: ${formatCost(total)} (estimate), ${formatCoverage(coverage)}.`),
    `Peak day: ${peak.date}, ${formatCpuMinutes(peak.cpuMs)} CPU minutes`,
    "",
    heading("Fixes:"),
    ...(redacted && report.fixes.length
      ? ["  Names are placeholders: run without --redact before copying a fix."]
      : []),
    ...renderFixes(report.fixes),
    ...breakdowns.flatMap((b) => ["", heading(`By ${b.name}:`), ...table(b.rows, total)]),
    "",
    heading("Waste signals:"),
    signal("Failed or canceled builds", report.failedOrCanceled),
    `${signal("Superseded preview builds", report.superseded)} (excludes replacements after --until)`,
    "",
    heading("Machine switches:"),
    ...(shown.length === 0 ? ["  none"] : shown.map(switchLine)),
    ...(hidden > 0 ? [`  ${formatInteger(hidden)} more`] : []),
    "",
    `Costs are estimates at ${rate} per CPU minute, before included usage or credits.`,
  ].join("\n")}\n`;
}
