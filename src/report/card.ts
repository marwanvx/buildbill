import { readFile } from "node:fs/promises";
import type { ActorKind } from "../analysis/actor.ts";
import type { Report } from "./report.ts";
import {
  disclaimer,
  formatCoverage,
  formatCpuMinutes,
  formatDollars,
  formatInteger,
  formatWindow,
} from "./text.ts";

const actors = {
  human: { label: "People", color: "#6ea8fe" },
  bot: { label: "Bots", color: "#f0b429" },
  "coding agent": { label: "Coding agents", color: "#d6409f" },
  unknown: { label: "Unknown", color: "#abb5bf" },
} satisfies Record<ActorKind, { label: string; color: string }>;

// Only fixed labels and formatted numbers enter the markup, even for an unredacted report.
export function cardText(report: Report, demo = false) {
  const { window, total, coverage, breakdowns, machineSwitches } = report;
  const rows = breakdowns.find((b) => b.name === "actor")?.rows;
  return {
    window: formatWindow(window),
    title: "Build CPU minutes",
    minutes: total.builds ? formatCpuMinutes(total.cpuMs) : "Unavailable",
    cost: total.builds ? `${formatDollars(total.microUsd)} (estimate)` : "Cost unavailable",
    coverage: formatCoverage(coverage),
    split: Object.entries(actors).flatMap(([kind, { label, color }]) => {
      const row = rows?.find((r) => r.label === kind);
      if (!row) return [];
      return [
        {
          text: `${label} ${formatCpuMinutes(row.cpuMs)}`,
          percent: total.cpuMs ? (row.cpuMs / total.cpuMs) * 100 : 0,
          color,
        },
      ];
    }),
    counts: [
      { value: formatInteger(report.failedOrCanceled.count), label: "failed or canceled" },
      { value: formatInteger(report.superseded.count), label: "superseded" },
      {
        value: formatInteger(machineSwitches.length),
        label: machineSwitches.length === 1 ? "machine switch" : "machine switches",
      },
    ],
    brand: demo ? "buildbill beta · Sample data" : "buildbill beta",
    disclaimer,
  };
}

export async function renderCard(report: Report, demo = false): Promise<Buffer> {
  const [{ Renderer }, data] = await Promise.all([
    import("@takumi-rs/core"),
    readFile(new URL("./fonts/Inter-SemiBold-subset.ttf", import.meta.url)),
  ]);
  const renderer = new Renderer();
  await renderer.registerFont({
    name: "Inter",
    data,
    weight: 600,
    style: "normal",
  });

  const card = cardText(report, demo);
  const div = (style: string, ...children: string[]) =>
    `<div style="display:flex;box-sizing:border-box;${style}">${children.join("")}</div>`;
  const markup = div(
    "width:1200px;height:630px;padding:48px 60px;flex-direction:column;background:#101419;color:#abb5bf;font-family:Inter;font-weight:600;font-size:24px",
    div(
      "justify-content:space-between;align-items:center",
      div("color:#f0b429;font-size:30px", card.brand),
      div("", card.window),
    ),
    div("margin-top:42px", card.title),
    div(
      "align-items:center;height:110px",
      div(`font-size:${card.minutes.length > 9 ? 68 : 92}px;color:#fff`, card.minutes),
      div("margin-left:40px;font-size:36px;color:#50ce85", card.cost),
    ),
    div("", card.coverage),
    div(
      "height:26px;margin-top:36px;border-radius:13px;overflow:hidden;background:#29313b",
      ...card.split.map(({ percent, color }) =>
        div(`width:${percent}%;height:26px;background:${color}`),
      ),
    ),
    div(
      "height:30px;margin-top:14px;font-size:21px;color:#e3e7ed",
      ...card.split.map(({ text, color }) =>
        div(
          "align-items:center;margin-right:32px",
          div(`width:14px;height:14px;border-radius:7px;background:${color};margin-right:10px`),
          text,
        ),
      ),
    ),
    div(
      "margin-top:42px;border-top:1px solid #39424d;padding-top:24px",
      ...card.counts.map(({ value, label }) =>
        div(
          "width:33.33%;flex-direction:column",
          div("font-size:44px;color:#fff", value),
          div("font-size:22px", label),
        ),
      ),
    ),
    div("margin-top:20px;font-size:20px", card.disclaimer),
  );
  return renderer.render(markup, { width: 1200, height: 630 });
}
