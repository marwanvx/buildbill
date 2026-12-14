import { projectLabels } from "../analysis/attributes.ts";
import { breakdowns, totalOf } from "../analysis/breakdown.ts";
import { fixes } from "../analysis/fixes.ts";
import { addToGroup } from "../analysis/group.ts";
import { failedOrCanceled, machineSwitches, superseded } from "../analysis/signals.ts";
import { type Build, coverageOf, isBilled } from "../model/build.ts";
import { PRICE_MICRO_USD_PER_CPU_MINUTE, PRICE_SOURCE } from "../model/money.ts";
import { type BillingWindow, pacificDay, retentionRisk, windowDates } from "../model/window.ts";

type ReportInput = {
  nowMs?: number;
  version: string;
  /** Team slug or id, undefined for a personal account. */
  scope: string | undefined;
  window: BillingWindow;
  unreadable: number;
  builds: readonly Build[];
};

export type Report = ReturnType<typeof reportOf>;

function dailyTotals(window: BillingWindow, builds: readonly Build[]) {
  const groups = new Map<string, Build[]>();
  for (const build of builds) addToGroup(groups, pacificDay(build.createdAt), build);
  return windowDates(window).map((date) => {
    const group = groups.get(date) ?? [];
    const billed = group.filter(isBilled);
    return {
      date,
      withBilling: billed.length,
      ...totalOf(
        billed.map((b) => b.charge.cpuMs),
        group.length,
      ),
    };
  });
}

export function reportOf({
  nowMs = Date.now(),
  version,
  scope,
  window,
  unreadable,
  builds,
}: ReportInput) {
  const labels = projectLabels(builds);
  const switches = machineSwitches(builds, labels);
  return {
    version,
    scope,
    window,
    retentionRisk: retentionRisk(window, nowMs),
    days: dailyTotals(window, builds),
    coverage: { ...coverageOf(builds), unreadable },
    price: { microUsdPerCpuMinute: PRICE_MICRO_USD_PER_CPU_MINUTE, source: PRICE_SOURCE },
    projectAliases: labels.aliases,
    ...breakdowns(builds, labels),
    failedOrCanceled: failedOrCanceled(builds),
    superseded: superseded(builds),
    machineSwitches: switches,
    fixes: fixes(builds, switches, labels),
  };
}
