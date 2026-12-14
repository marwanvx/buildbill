import { pacificDay } from "../model/window.ts";
import { renderFixSnippet } from "./fixes.ts";
import type { Report } from "./report.ts";
import { disclaimer } from "./text.ts";

export function toJson(report: Report) {
  return {
    schemaVersion: 1,
    version: report.version,
    disclaimer,
    scope: report.scope ?? null,
    window: {
      since: pacificDay(report.window.sinceMs),
      until: pacificDay(report.window.untilMs),
      timeZone: "Pacific Time",
      ...report.window,
    },
    days: report.days,
    coverage: report.coverage,
    price: report.price,
    total: report.total,
    breakdowns: report.breakdowns.map(({ name, rows }) => ({
      name,
      rows: rows.map(({ kind, label, builds, cpuMs, microUsd }) => ({
        kind,
        key: kind === "unavailable" ? null : label,
        builds,
        cpuMs,
        microUsd,
      })),
    })),
    failedOrCanceled: report.failedOrCanceled,
    superseded: report.superseded,
    machineSwitches: report.machineSwitches,
    fixes: report.fixes.map((fix) => ({ ...fix, snippet: renderFixSnippet(fix) })),
  };
}
