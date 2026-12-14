import {
  type BilledBuild,
  type Build,
  isBilled,
  type Machine,
  UNREADABLE_TARGET,
} from "../model/build.ts";
import { type CpuMs, type MicroUsd, microUsd, sumCpuMs } from "../model/money.ts";
import { attributeText, projectLabels } from "./attributes.ts";
import { addToGroup } from "./group.ts";

export type WasteSignal = { count: number; cpuMs: CpuMs; microUsd: MicroUsd; uids: string[] };

export type MachineSwitch = {
  project: string;
  projectKey: string;
  at: number;
  uid: string;
  from: Machine;
  to: Machine;
  elastic: boolean;
};

function signalOf(builds: readonly BilledBuild[]): WasteSignal {
  const cpu = sumCpuMs(builds.map((b) => b.charge.cpuMs));
  return {
    count: builds.length,
    cpuMs: cpu,
    microUsd: microUsd(cpu),
    uids: builds.map((b) => b.uid),
  };
}

export const byTimeThenUid = (a: Build, b: Build) =>
  a.createdAt - b.createdAt || (a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0);

/** Without a projectId or name a build cannot be tied to a project: never guessed. */
export function projectKey(b: Build): string | undefined {
  return attributeText(b.projectId) ?? attributeText(b.name);
}

function branchKey(b: Build): string | undefined {
  const project = projectKey(b);
  const branch = b.gitSource?.ref;
  return project === undefined || !branch ? undefined : `${project}\u0000${branch}`;
}

export function failedOrCanceled(builds: readonly Build[]): WasteSignal {
  return signalOf(
    builds.filter(isBilled).filter((b) => b.readyState === "ERROR" || b.readyState === "CANCELED"),
  );
}

/** Billed non-production builds replaced by a newer push on the same project and branch before they were ready. */
export function superseded(builds: readonly Build[]): WasteSignal {
  const created = new Map<string, number[]>();
  for (const b of builds) {
    const key = branchKey(b);
    if (key !== undefined) addToGroup(created, key, b.createdAt);
  }
  for (const times of created.values()) times.sort((a, b) => a - b);

  const hit = builds.filter(isBilled).filter((a) => {
    const key = branchKey(a);
    if (
      key === undefined ||
      a.target === "production" ||
      a.target === UNREADABLE_TARGET ||
      a.ready === undefined
    )
      return false;
    const times = created.get(key) ?? [];
    // first createdAt strictly after A's: binary search
    let lo = 0;
    let hi = times.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if ((times[mid] ?? Number.POSITIVE_INFINITY) <= a.createdAt) lo = mid + 1;
      else hi = mid;
    }
    return (times[lo] ?? Number.POSITIVE_INFINITY) < a.ready;
  });
  return signalOf(hit.sort(byTimeThenUid));
}

export function machineSwitches(
  builds: readonly Build[],
  { projectLabel } = projectLabels(builds),
): MachineSwitch[] {
  const perProject = new Map<string, Build[]>();
  for (const b of builds) {
    const key = projectKey(b);
    if (key !== undefined && b.machine !== undefined) addToGroup(perProject, key, b);
  }
  const switches: MachineSwitch[] = [];
  for (const key of [...perProject.keys()].sort()) {
    let prev: Machine | undefined;
    for (const b of (perProject.get(key) ?? []).sort(byTimeThenUid)) {
      const purchaseType = b.machine?.purchaseType;
      const cores = b.machine?.cores;
      if (purchaseType === undefined || cores === undefined) continue;
      const to = { purchaseType, cores };
      if (prev && (prev.purchaseType !== purchaseType || prev.cores !== cores)) {
        switches.push({
          project: projectLabel(b) ?? key,
          projectKey: key,
          at: b.createdAt,
          uid: b.uid,
          from: prev,
          to,
          elastic: b.machine?.machineSelectionType === "elastic",
        });
      }
      prev = to;
    }
  }
  return switches;
}
