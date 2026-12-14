import type { Build } from "../model/build.ts";

/** A usable attribute value: a non-empty string. Anything else (missing, wrong-typed, empty) is unavailable. */
export function attributeText(value: unknown): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}

export function projectLabels(builds: readonly Build[]) {
  const names = new Map<string, { name: string; createdAt: number }>();
  const ids = new Map<string, Set<string>>();
  for (const b of builds) {
    const id = attributeText(b.projectId);
    const name = attributeText(b.name);
    if (!id || !name) continue;
    if (b.createdAt > (names.get(id)?.createdAt ?? -Infinity))
      names.set(id, { name, createdAt: b.createdAt });
    const matches = ids.get(name) ?? new Set<string>();
    matches.add(id);
    ids.set(name, matches);
  }
  function projectsFor(b: Build): string[] {
    if (b.projectId) return [b.projectId];
    if (!b.name) return [];
    return [...(ids.get(b.name) ?? [b.name])];
  }

  function unambiguousProjectLabel(key: string) {
    const name = names.get(key)?.name;
    return name && ids.get(name)?.size === 1 ? name : key;
  }
  function projectLabel(b: Build) {
    const name = attributeText(b.name);
    return name && (ids.get(name)?.size ?? 0) <= 1 ? name : attributeText(b.projectId);
  }
  const aliases = new Map<string, string>();
  for (const b of builds) {
    if (!b.projectId) continue;
    const label = projectLabel(b);
    const current = unambiguousProjectLabel(b.projectId);
    if (label && label !== current) aliases.set(label, current);
  }
  return { projectsFor, unambiguousProjectLabel, projectLabel, aliases };
}

export const branchLabel = (project: string | undefined, ref: string) =>
  `${project ?? "unavailable"}/${ref}`;
