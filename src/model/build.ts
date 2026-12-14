import { type CpuMs, cpuMs } from "./money.ts";

/** What a build cost: its own billed CPU, or no usable figure (never estimated). */
export type Charge = { kind: "billed"; cpuMs: CpuMs } | { kind: "unavailable" };

/** Every field optional: a missing or wrong-typed value is "unavailable". `target` null is a preview deployment. */
export type Attribution = {
  name?: string | undefined;
  projectId?: string | undefined;
  target?: string | null | undefined;
  source?: string | undefined;
  creator?:
    | { type?: string | undefined; username?: string | undefined; githubLogin?: string | undefined }
    | undefined;
  attribution?:
    | { gitUser?: { login?: string | undefined; type?: string | undefined } | undefined }
    | undefined;
  gitSource?: { type?: string | undefined; ref?: string | undefined } | undefined;
};

/** One counted deployment: its list attribution, detail state and machine, and its charge. */
export type Build = Attribution & {
  uid: string;
  createdAt: number;
  readyState?: string | undefined;
  ready?: number | undefined;
  machine?:
    | {
        purchaseType?: string | undefined;
        machineSelectionType?: string | undefined;
        cores?: number | undefined;
      }
    | undefined;
  charge: Charge;
};

/** A billed CPU figure must be a non-negative safe integer of milliseconds; anything else is unavailable. */
export function chargeOf(cpuTimeForBilling: number | undefined): Charge {
  if (cpuTimeForBilling === undefined) return { kind: "unavailable" };
  try {
    return { kind: "billed", cpuMs: cpuMs(cpuTimeForBilling) };
  } catch (err) {
    if (err instanceof RangeError) return { kind: "unavailable" };
    throw err;
  }
}

export type Coverage = { total: number; withBilling: number; unavailable: number };

export function coverageOf(builds: readonly Build[]): Coverage {
  const withBilling = builds.filter((b) => b.charge.kind === "billed").length;
  return { total: builds.length, withBilling, unavailable: builds.length - withBilling };
}
