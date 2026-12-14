// Downloads the pinned oracle sources into the cache and verifies every sha256 (docs/ORACLE.md).
// `node tools/oracle/fetch.ts` verifies; `--pin` fills empty sha256 values in the manifest (a new pin).
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, normalize } from "node:path";

type FileEntry = { name: string; url: string; cache: string; sha256: string };

const manifestPath = process.env.ORACLE_MANIFEST ?? join(import.meta.dirname, "manifest.json");
const cacheDir = process.env.ORACLE_CACHE_DIR ?? join(import.meta.dirname, "cache");
const pinMode = process.argv.includes("--pin");

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function text(o: Record<string, unknown>, key: string, allowEmpty = false): string {
  const v = o[key];
  if (typeof v !== "string" || (!allowEmpty && v === "")) {
    throw new Error(`manifest entry ${String(o.name)}: "${key}" must be a non-empty string`);
  }
  return v;
}

function parseManifest(raw: unknown): { doc: Record<string, unknown>; files: FileEntry[] } {
  if (!isRecord(raw) || raw.version !== 1 || !Array.isArray(raw.entries)) {
    throw new Error("manifest: expected { version: 1, entries: [...] }");
  }
  const files: FileEntry[] = [];
  for (const e of raw.entries) {
    if (!isRecord(e)) throw new Error("manifest: entry is not an object");
    if (e.kind === "reference") {
      for (const k of ["name", "url", "checked", "quote"]) text(e, k);
    } else if (e.kind === "file") {
      const entry = {
        name: text(e, "name"),
        url: text(e, "url"),
        cache: text(e, "cache"),
        sha256: text(e, "sha256", true),
      };
      if (isAbsolute(entry.cache) || normalize(entry.cache).startsWith("..")) {
        throw new Error(`manifest entry ${entry.name}: cache path must stay inside the cache dir`);
      }
      if (entry.sha256 !== "" && !/^[0-9a-f]{64}$/.test(entry.sha256)) {
        throw new Error(`manifest entry ${entry.name}: sha256 must be 64 lowercase hex chars`);
      }
      files.push(entry);
    } else {
      throw new Error(`manifest entry ${String(e.name)}: kind must be "file" or "reference"`);
    }
  }
  return { doc: raw, files };
}

const sha256 = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

async function readCached(path: string): Promise<Buffer | undefined> {
  try {
    return await readFile(path);
  } catch (err) {
    if (err instanceof Error && "code" in err && err.code === "ENOENT") return undefined;
    throw err;
  }
}

async function download(url: string): Promise<Buffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

const { doc, files } = parseManifest(JSON.parse(await readFile(manifestPath, "utf8")));
const failures: string[] = [];
let pinned = 0;

for (const f of files) {
  const path = join(cacheDir, f.cache);
  let body = await readCached(path);
  const cached = body !== undefined;
  try {
    body ??= await download(f.url);
  } catch (err) {
    failures.push(`${f.cache}: download failed (${err instanceof Error ? err.message : err})`);
    continue;
  }
  const actual = sha256(body);
  if (f.sha256 === "" && pinMode) {
    f.sha256 = actual;
    pinned++;
  } else if (f.sha256 === "") {
    failures.push(`${f.cache}: manifest has no sha256 (run with --pin to record one)`);
    continue;
  } else if (actual !== f.sha256) {
    failures.push(
      `${f.cache}: ${cached ? "cached file differs from" : "download differs from"} manifest sha256 ` +
        `(expected ${f.sha256}, got ${actual}); delete it only if the pin was changed on purpose`,
    );
    continue;
  }
  if (!cached) {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, body);
  }
}

if (pinned > 0 && failures.length === 0 && Array.isArray(doc.entries)) {
  const bySha = new Map(files.map((f) => [f.name, f.sha256]));
  for (const e of doc.entries) {
    if (isRecord(e) && typeof e.name === "string" && bySha.has(e.name))
      e.sha256 = bySha.get(e.name);
  }
  await writeFile(manifestPath, `${JSON.stringify(doc, null, 2)}\n`);
  console.log(`pinned ${pinned} sha256 values in ${manifestPath}`);
}

if (failures.length > 0) {
  console.error(`oracle:fetch FAILED (${failures.length} of ${files.length} files):`);
  for (const line of failures) console.error(`  ${line}`);
  process.exit(1);
}
console.log(`oracle:fetch ok: ${files.length} files verified in ${cacheDir}`);
