// Downloads the pinned oracle sources into the cache and verifies every sha256 (docs/ORACLE.md).
// `node tools/oracle/fetch.ts` verifies; `--pin` fills empty sha256 values in the manifest (a new pin).
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, normalize } from "node:path";
import { cacheDir, isRecord, manifestPath, readIfExists, sha256 } from "../shared.ts";

type FileEntry = { name: string; url: string; cache: string; sha256: string };

const pinMode = process.argv.includes("--pin");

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

async function download(url: string): Promise<Buffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

const { doc, files } = parseManifest(JSON.parse(await readFile(manifestPath, "utf8")));
const failures: string[] = [];
let pinned = 0;

async function verify(f: FileEntry) {
  const path = join(cacheDir, f.cache);
  let body = pinMode && f.sha256 === "" ? undefined : await readIfExists(path);
  const cached = body !== undefined;
  try {
    body ??= await download(f.url);
  } catch (err) {
    return `${f.cache}: download failed (${err instanceof Error ? err.message : err})`;
  }
  const actual = sha256(body);
  if (f.sha256 === "" && pinMode) {
    f.sha256 = actual;
    pinned++;
  } else if (f.sha256 === "") {
    return `${f.cache}: manifest has no sha256 (run with --pin to record one)`;
  } else if (actual !== f.sha256) {
    return (
      `${f.cache}: ${cached ? "cached file differs from" : "download differs from"} manifest sha256 ` +
      `(expected ${f.sha256}, got ${actual}); delete it only if the pin was changed on purpose`
    );
  }
  if (!cached) {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, body);
  }
}

const batchSize = 6;
for (let i = 0; i < files.length; i += batchSize) {
  const results = await Promise.all(files.slice(i, i + batchSize).map(verify));
  for (const failure of results) {
    if (failure) failures.push(failure);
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
