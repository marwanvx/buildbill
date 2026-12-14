import { z } from "zod";
import { type Build, isBilled } from "../model/build.ts";
import { type CpuMs, microUsd, sumCpuMs } from "../model/money.ts";
import { actorKind } from "./actor.ts";
import { attributeText } from "./attributes.ts";
import { type Breakdowns, rowsOf } from "./breakdown.ts";
import { addToGroup } from "./group.ts";
import { byTimeThenUid, type MachineSwitch, machineSwitches, projectKey } from "./signals.ts";

// PATCH /v9/projects/{idOrName} resourceConfig.buildMachineType (docs/ORACLE.md).
const machineType = z.enum(["standard", "basic", "enhanced", "turbo", "elastic"]);
export type Fix = Breakdowns["total"] &
  (
    | { kind: "ignoreCommand"; config: { logins: string[] } }
    | { kind: "deploymentEnabled"; config: { branches: string[] } }
    | { kind: "buildMachine"; config: { project: string; machine: z.infer<typeof machineType> } }
  );

function addressed(values: CpuMs[], builds = values.length) {
  const cpuMs = sumCpuMs(values);
  return { builds, cpuMs, microUsd: microUsd(cpuMs) };
}

export function fixes(builds: readonly Build[], switches = machineSwitches(builds)): Fix[] {
  const result: Fix[] = [];
  const logins = new Set<string>();
  const bots: CpuMs[] = [];
  const previews: { key: string; ms: CpuMs }[] = [];
  for (const b of builds) {
    if (!isBilled(b) || b.target === "production") continue;
    const kind = actorKind(b);
    const login = attributeText(b.attribution?.gitUser?.login);
    if (login && !login.includes("\0") && (kind === "bot" || kind === "coding agent")) {
      logins.add(login);
      bots.push(b.charge.cpuMs);
      continue;
    }
    const key = attributeText(b.gitSource?.ref);
    if (key && key !== "unavailable") previews.push({ key, ms: b.charge.cpuMs });
  }
  if (bots.length)
    result.push({
      kind: "ignoreCommand",
      config: { logins: [...logins].sort() },
      ...addressed(bots),
    });
  const top = rowsOf(previews).slice(0, 5);
  if (top.length)
    result.push({
      kind: "deploymentEnabled",
      config: { branches: top.map((r) => r.label) },
      ...addressed(
        top.map((r) => r.cpuMs),
        top.reduce((n, r) => n + r.builds, 0),
      ),
    });
  if (switches.length) result.push(...machineFixes(builds, switches));
  return result;
}

function machineFixes(builds: readonly Build[], switches: readonly MachineSwitch[]): Fix[] {
  const starts = new Map(switches.map((s) => [s.uid, s]));
  const active = new Map<string, MachineSwitch>();
  const charges = new Map<MachineSwitch, CpuMs[]>();
  for (const b of [...builds].sort(byTimeThenUid)) {
    const start = starts.get(b.uid);
    if (start) active.set(start.projectKey, start);
    const key = projectKey(b);
    if (key === undefined || !isBilled(b)) continue;
    const move = active.get(key);
    if (
      move &&
      b.machine?.purchaseType === move.to.purchaseType &&
      b.machine.cores === move.to.cores
    )
      addToGroup(charges, move, b.charge.cpuMs);
  }
  const result: Fix[] = [];
  for (const move of switches) {
    if (!move.elastic || move.to.cores <= move.from.cores) continue;
    const previous = machineType.safeParse(move.from.purchaseType);
    if (!previous.success) continue;
    result.push({
      kind: "buildMachine",
      config: { project: move.project, machine: previous.data },
      ...addressed(charges.get(move) ?? []),
    });
  }
  return result;
}
