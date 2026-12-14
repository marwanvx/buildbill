import type { Attribution } from "../model/build.ts";

/** A usable attribute value: a non-empty string. Anything else (missing, wrong-typed, empty) is unavailable. */
export function attributeText(value: unknown): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}

export const projectLabel = (b: Attribution) => attributeText(b.name) ?? attributeText(b.projectId);

export const branchLabel = (project: string | undefined, ref: string) =>
  `${project ?? "unavailable"}/${ref}`;
