/** A usable attribute value: a non-empty string. Anything else (missing, wrong-typed, empty) is unavailable. */
export function attributeText(value: unknown): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}
