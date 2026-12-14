import { breakdowns } from "../analysis/breakdown.ts";
import { fixes } from "../analysis/fixes.ts";
import { failedOrCanceled, machineSwitches, superseded } from "../analysis/signals.ts";
import { type Build, coverageOf } from "../model/build.ts";
import { PRICE_MICRO_USD_PER_CPU_MINUTE, PRICE_SOURCE } from "../model/money.ts";
import type { BillingWindow } from "../model/window.ts";

type ReportInput = {
  version: string;
  /** Team slug or id, undefined for a personal account. */
  scope: string | undefined;
  window: BillingWindow;
  unreadable: number;
  builds: readonly Build[];
};

export type Report = ReturnType<typeof reportOf>;

export function reportOf({ version, scope, window, unreadable, builds }: ReportInput) {
  const switches = machineSwitches(builds);
  return {
    version,
    scope,
    window,
    coverage: { ...coverageOf(builds), unreadable },
    price: { microUsdPerCpuMinute: PRICE_MICRO_USD_PER_CPU_MINUTE, source: PRICE_SOURCE },
    ...breakdowns(builds),
    failedOrCanceled: failedOrCanceled(builds),
    superseded: superseded(builds),
    machineSwitches: switches,
    fixes: fixes(builds, switches),
  };
}
