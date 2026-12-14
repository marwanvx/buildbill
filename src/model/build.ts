import { z } from "zod";
import { type CpuMs, cpuMs } from "./money.ts";

/** What a build cost: its own billed CPU, or no usable figure (never estimated). */
type Charge = { kind: "billed"; cpuMs: CpuMs } | { kind: "unavailable" } | { kind: "failed" };

export const UNREADABLE_TARGET = Symbol("unreadable target");

// Keep future API strings intact without allowing arbitrary strings in code constructing builds.
export const targetSchema = z
  .enum(["production", "staging"])
  .or(z.string().min(1).brand<"OtherTarget">())
  .nullable()
  .or(z.transform((): typeof UNREADABLE_TARGET => UNREADABLE_TARGET));
export const readyStateSchema = z
  .enum(["BLOCKED", "BUILDING", "CANCELED", "ERROR", "INITIALIZING", "QUEUED", "READY"])
  .or(z.string().brand<"OtherReadyState">());

export type Machine = { purchaseType: string; cores: number };

export function machineLabel(machine: Machine): string {
  return `${machine.purchaseType}, ${machine.cores} vCPU`;
}

/** Every field optional: a missing or wrong-typed value is "unavailable". Null or absent target means preview. */
export type Attribution = {
  name?: string | undefined;
  projectId?: string | undefined;
  target?: z.infer<typeof targetSchema> | undefined;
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
  readyState?: z.infer<typeof readyStateSchema> | undefined;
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

export type BilledBuild = Build & { charge: { kind: "billed" } };

export function isBilled(b: Build): b is BilledBuild {
  return b.charge.kind === "billed";
}

type Coverage = { total: number; withBilling: number; unavailable: number; failed: number };

export function coverageOf(builds: readonly Build[]): Coverage {
  const counts = { billed: 0, unavailable: 0, failed: 0 };
  for (const { charge } of builds) counts[charge.kind]++;
  return {
    total: builds.length,
    withBilling: counts.billed,
    unavailable: counts.unavailable,
    failed: counts.failed,
  };
}
