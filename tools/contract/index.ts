// `pnpm contract`: every Vercel field read is registered (src/vercel/fields.ts), every registry entry is in its
// pinned source, every test fixture names its oracle source. Env overrides exist for tests, as in tools/oracle/fetch.ts.
import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { parseSync } from "oxc-parser";
import type { Field } from "../../src/vercel/fields.ts";

const root = process.env.CONTRACT_ROOT ?? join(import.meta.dirname, "../..");
const manifestPath =
  process.env.ORACLE_MANIFEST ?? join(import.meta.dirname, "../oracle/manifest.json");
const cacheDir = process.env.ORACLE_CACHE_DIR ?? join(import.meta.dirname, "../oracle/cache");
const failures: string[] = [];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function child(v: unknown, key: string): unknown {
  return isRecord(v) && Object.hasOwn(v, key) ? v[key] : undefined;
}

async function readIfExists(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, "utf8");
  } catch (err) {
    if (err instanceof Error && "code" in err && err.code === "ENOENT") return undefined;
    throw err;
  }
}

const registryModule: { FIELDS: readonly Field[] } = await import(
  pathToFileURL(join(root, "src/vercel/fields.ts")).href
);
const fields = registryModule.FIELDS;
const manifestEntries = child(JSON.parse(await readFile(manifestPath, "utf8")), "entries");
const entries: unknown[] = Array.isArray(manifestEntries) ? manifestEntries : [];

// Check a: every key of a z.object(...) in src/vercel/*.ts is a registry path, or the parent of one.
const registered = (path: string) =>
  fields.some((f) => f.path === path || f.path.startsWith(`${path}.`));
const zodObjects = new Set(["object", "looseObject", "strictObject"]);

// shortcut: only z.object-style calls with a literal shape are read; .extend() and spreads are not followed.
function shapeOf(node: Record<string, unknown>): { name: string; args: unknown } | undefined {
  const callee = child(node, "callee");
  const name = child(child(callee, "property"), "name");
  if (node.type !== "CallExpression" || child(child(callee, "object"), "name") !== "z") return;
  return typeof name === "string" && zodObjects.has(name)
    ? { name, args: node.arguments }
    : undefined;
}

function checkSchemas(file: string, text: string) {
  const at = (node: unknown) => {
    const start = child(node, "start");
    return `${relative(root, file).replaceAll("\\", "/")}:${typeof start === "number" ? text.slice(0, start).split("\n").length : 0}`;
  };
  const walk = (node: unknown, prefix: string): void => {
    if (Array.isArray(node)) {
      for (const n of node) walk(n, prefix);
      return;
    }
    if (!isRecord(node)) return;
    const shape = shapeOf(node);
    if (!shape) {
      for (const v of Object.values(node)) walk(v, prefix);
      return;
    }
    const literal = Array.isArray(shape.args) ? shape.args[0] : undefined;
    const props = child(literal, "properties");
    if (child(literal, "type") !== "ObjectExpression" || !Array.isArray(props)) {
      failures.push(
        `${at(node)}: z.${shape.name}() needs an object literal so its keys can be checked`,
      );
      return;
    }
    for (const p of props) {
      const key = child(p, "key");
      const name = child(key, "type") === "Identifier" ? child(key, "name") : child(key, "value");
      if (
        child(p, "type") !== "Property" ||
        child(p, "computed") === true ||
        typeof name !== "string"
      ) {
        failures.push(
          `${at(p)}: only plain keys are allowed in z.${shape.name}(): no spread or computed key`,
        );
        continue;
      }
      const path = prefix === "" ? name : `${prefix}.${name}`;
      if (!registered(path)) {
        failures.push(
          `${at(p)}: field "${path}" is not in the field registry (src/vercel/fields.ts)`,
        );
      }
      walk(child(p, "value"), path);
    }
  };
  walk(parseSync(file, text, { lang: "ts" }).program, "");
}

const vercelDir = join(root, "src/vercel");
for (const name of (await readdir(vercelDir)).filter((n) => n.endsWith(".ts"))) {
  const file = join(vercelDir, name);
  checkSchemas(file, await readFile(file, "utf8"));
}

// Check b: every registry entry exists in its cached source.
function deref(spec: unknown, ref: string): unknown {
  if (!ref.startsWith("#/")) return undefined;
  return ref
    .slice(2)
    .split("/")
    .reduce((n, k) => child(n, k.replaceAll("~1", "/").replaceAll("~0", "~")), spec);
}

function resolves(schema: unknown, segs: readonly string[], spec: unknown, depth = 0): boolean {
  if (!isRecord(schema) || depth > 40) return false;
  if (typeof schema.$ref === "string")
    return resolves(deref(spec, schema.$ref), segs, spec, depth + 1);
  const [head, ...rest] = segs;
  if (head === undefined) return true;
  if (resolves(child(schema.properties, head), rest, spec, depth + 1)) return true;
  return ["allOf", "oneOf", "anyOf"].some((k) => {
    const variants = schema[k];
    return Array.isArray(variants) && variants.some((v) => resolves(v, segs, spec, depth + 1));
  });
}

const path = (v: unknown, ...keys: string[]) => keys.reduce(child, v);

const loaded = new Map<string, { text: string; spec: unknown } | undefined>();
async function load(name: string) {
  if (loaded.has(name)) return loaded.get(name);
  const cache = child(
    entries.find((e) => child(e, "name") === name),
    "cache",
  );
  let source: { text: string; spec: unknown } | undefined;
  if (typeof cache === "string") {
    const text = await readIfExists(join(cacheDir, cache));
    if (text === undefined)
      failures.push(`source file ${cache} is missing from ${cacheDir}: run pnpm oracle:fetch`);
    else source = { text, spec: cache.endsWith(".json") ? JSON.parse(text) : undefined };
  }
  loaded.set(name, source);
  return source;
}

for (const f of fields) {
  const src = await load(f.source);
  const segs = f.path.split(".");
  const found =
    src !== undefined &&
    (f.get === undefined
      ? // shortcut: only checks that each path segment is read as a property in the CLI file; parse it if that gives a false pass
        segs.every((s) => src.text.includes(`.${s}`))
      : resolves(
          path(
            src.spec,
            "paths",
            f.get,
            "get",
            "responses",
            "200",
            "content",
            "application/json",
            "schema",
          ),
          segs,
          src.spec,
        ));
  if (!found) {
    failures.push(
      `registry entry "${f.path}" is not in its source ${f.source}${f.get ? ` (GET ${f.get})` : ""}`,
    );
  }
}

// Check c: a fixture is JSON {"source": <manifest entry name, optionally "#anchor", or URL>, "body": <response>} (CONTRIBUTING.md "Fixtures").
const names = new Set(entries.map((e) => child(e, "name")));
const fixtureDir = join(root, "test/fixtures");
const fixtures = await readdir(fixtureDir, { recursive: true, withFileTypes: true }).catch(
  () => [],
);
const fixtureFiles = fixtures.filter((d) => d.isFile());
for (const e of fixtureFiles) {
  const file = join(e.parentPath, e.name);
  let doc: unknown;
  try {
    doc = JSON.parse(await readFile(file, "utf8"));
  } catch {}
  const src = child(doc, "source");
  if (
    !isRecord(doc) ||
    !("body" in doc) ||
    typeof src !== "string" ||
    !(names.has(src.split("#")[0]) || /^https?:\/\//.test(src))
  ) {
    failures.push(
      `${relative(root, file).replaceAll("\\", "/")}: fixture does not name its oracle source; expected JSON {"source": <manifest entry name, optionally "#anchor", or URL>, "body": ...} (CONTRIBUTING.md "Fixtures")`,
    );
  }
}

if (failures.length > 0) {
  console.error(`contract FAILED (${failures.length}):`);
  for (const line of failures) console.error(`  ${line}`);
  process.exit(1);
}
console.log(`contract ok: ${fields.length} registry entries, ${fixtureFiles.length} fixture files`);
