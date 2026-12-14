import { z } from "zod";
import { type Build, isBilled, UNREADABLE_TARGET } from "../model/build.ts";
import type { CpuMs } from "../model/money.ts";
import { type ActorKind, actorKind } from "./actor.ts";
import { attributeText, projectLabels } from "./attributes.ts";
import { type BuildTotal, rowsOf, totalOf, totalRows } from "./breakdown.ts";
import { addToGroup } from "./group.ts";
import { byTimeThenUid, type MachineSwitch, machineSwitches, projectKey } from "./signals.ts";

// PATCH /v9/projects/{idOrName} resourceConfig.buildMachineType (docs/ORACLE.md).
const machineType = z.enum(["standard", "basic", "enhanced", "turbo", "elastic"]);
const preset = "Only build previews for pull requests";
const isAutomated = (kind: ActorKind) => kind === "bot" || kind === "coding agent";

export type Fix = BuildTotal &
  (
    | { kind: "pullRequestOnly"; config: { preset: typeof preset } }
    | { kind: "ignoreCommand"; config: { logins: string[] } }
    | { kind: "deploymentEnabled"; config: { project: string; branches: string[] } }
    | { kind: "buildMachine"; config: { project: string; machine: "enhanced"; from: "turbo" } }
    | { kind: "buildMachine"; config: { project: string; machine: z.infer<typeof machineType> } }
  );

export function fixes(
  builds: readonly Build[],
  switches = machineSwitches(builds),
  labels = projectLabels(builds),
): Fix[] {
  const result: Fix[] = [];
  const logins = new Set<string>();
  const humanLogins = new Set<string>();
  const candidates: CpuMs[] = [];
  const bots: CpuMs[] = [];
  const previews = new Map<string, { key: string; ms: CpuMs }[]>();
  const { projectsFor, unambiguousProjectLabel } = labels;
  for (const b of builds) {
    const login = attributeText(b.attribution?.gitUser?.login);
    if (login && actorKind(b) === "human") humanLogins.add(login.toLowerCase());
  }

  // A name shared by multiple IDs protects all matches but cannot identify a preview safely.
  const protectedBranches = new Map<string, Set<string>>();
  for (const b of builds) {
    const ref = attributeText(b.gitSource?.ref);
    if ((b.target !== "production" && b.target !== UNREADABLE_TARGET) || !ref) continue;
    const projects = protectedBranches.get(ref) ?? new Set<string>();
    for (const project of projectsFor(b)) projects.add(project);
    protectedBranches.set(ref, projects);
  }
  for (const b of builds) {
    if (!isBilled(b) || b.target === "production" || b.target === UNREADABLE_TARGET) continue;
    const key = attributeText(b.gitSource?.ref);
    const [project, ambiguous] = projectsFor(b);
    const eligibleBranch =
      project &&
      !ambiguous &&
      key &&
      key !== "unavailable" &&
      !protectedBranches.get(key)?.has(project);
    const actor = actorKind(b);
    const provider = b.gitSource?.type;
    if (
      b.target == null &&
      (provider === "github" || provider === "gitlab") &&
      (eligibleBranch || isAutomated(actor))
    )
      candidates.push(b.charge.cpuMs);
    const kind = actorKind({ attribution: b.attribution });
    const login = attributeText(b.attribution?.gitUser?.login);
    // The generated ignoreCommand only skips VERCEL_ENV=preview, so staging builds must not count toward it.
    if (
      b.target == null &&
      login &&
      !login.includes("\0") &&
      !humanLogins.has(login.toLowerCase()) &&
      isAutomated(kind)
    ) {
      logins.add(login);
      bots.push(b.charge.cpuMs);
      continue;
    }
    if (eligibleBranch) addToGroup(previews, project, { key, ms: b.charge.cpuMs });
  }
  if (candidates.length)
    result.push({
      kind: "pullRequestOnly",
      config: { preset },
      ...totalOf(candidates),
    });
  if (bots.length)
    result.push({
      kind: "ignoreCommand",
      config: { logins: [...logins].sort() },
      ...totalOf(bots),
    });
  const branches = [...previews].map(
    ([key, values]): Extract<Fix, { kind: "deploymentEnabled" }> => {
      const project = unambiguousProjectLabel(key);
      const top = rowsOf(values).slice(0, 5);
      return {
        kind: "deploymentEnabled",
        config: { project, branches: top.map((r) => r.label) },
        ...totalRows(top),
      };
    },
  );
  branches.sort((a, b) => b.cpuMs - a.cpuMs || a.config.project.localeCompare(b.config.project));
  result.push(...branches.slice(0, 3));
  if (switches.length) result.push(...machineFixes(builds, switches));
  for (const [key, charges] of fixedTurboCharges(builds, switches, projectsFor)) {
    const project = unambiguousProjectLabel(key);
    result.push({
      kind: "buildMachine",
      config: { project, machine: "enhanced", from: "turbo" },
      ...totalOf(charges),
    });
  }
  return result;
}

function fixedTurboCharges(
  builds: readonly Build[],
  switches: readonly MachineSwitch[],
  projectsFor: ReturnType<typeof projectLabels>["projectsFor"],
) {
  const elastic = new Set(switches.filter((move) => move.elastic).map((move) => move.uid));
  const excluded = new Set<string>();
  const turbo = new Map<string, CpuMs[]>();
  for (const b of builds) {
    if (!isBilled(b) && !elastic.has(b.uid)) continue;
    const matches = projectsFor(b);
    const [key] = matches;
    if (
      matches.length !== 1 ||
      elastic.has(b.uid) ||
      b.machine?.machineSelectionType !== "fixed" ||
      b.machine.purchaseType !== "turbo" ||
      b.machine.cores !== 30
    ) {
      for (const project of matches) excluded.add(project);
    } else if (key && isBilled(b)) addToGroup(turbo, key, b.charge.cpuMs);
  }
  for (const key of excluded) turbo.delete(key);
  return turbo;
}

function machineFixes(builds: readonly Build[], switches: readonly MachineSwitch[]): Fix[] {
  const starts = new Map(switches.map((s) => [s.uid, s]));
  const active = new Map<string, MachineSwitch>();
  const charges = new Map<string, CpuMs[]>();
  const firstIncrease = new Map<string, MachineSwitch>();
  for (const move of switches) {
    if (!move.elastic || move.to.cores <= move.from.cores) continue;
    if (!firstIncrease.has(move.projectKey)) firstIncrease.set(move.projectKey, move);
  }
  for (const b of [...builds].sort(byTimeThenUid)) {
    const start = starts.get(b.uid);
    if (start) active.set(start.projectKey, start);
    const key = projectKey(b);
    if (key === undefined || !isBilled(b)) continue;
    const move = active.get(key);
    if (
      move?.elastic &&
      move.to.cores > move.from.cores &&
      b.machine?.purchaseType === move.to.purchaseType &&
      b.machine.cores === move.to.cores
    )
      addToGroup(charges, key, b.charge.cpuMs);
  }
  const result: Fix[] = [];
  for (const [key, move] of firstIncrease) {
    const target = machineType.safeParse(move.from.purchaseType);
    if (!target.success) continue;
    result.push({
      kind: "buildMachine",
      config: { project: move.project, machine: target.data },
      ...totalOf(charges.get(key) ?? []),
    });
  }
  return result;
}
