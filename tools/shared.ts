import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

// The env overrides exist for tests.
export const manifestPath =
  process.env.ORACLE_MANIFEST ?? join(import.meta.dirname, "oracle/manifest.json");
export const cacheDir = process.env.ORACLE_CACHE_DIR ?? join(import.meta.dirname, "oracle/cache");

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function child(v: unknown, key: string): unknown {
  return isRecord(v) && Object.hasOwn(v, key) ? v[key] : undefined;
}

export const sha256 = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

export async function readIfExists(path: string): Promise<Buffer | undefined> {
  try {
    return await readFile(path);
  } catch (err) {
    if (err instanceof Error && "code" in err && err.code === "ENOENT") return undefined;
    throw err;
  }
}
