// Weekly drift check (docs/ORACLE.md): downloads every pinned file at its upstream head, lists the files whose sha256
// moved, and re-runs the contract's registry check (tools/contract) against the heads.
// Exit 0: every registry field is still in its head source. Exit 10: one is missing (report on stdout and in DRIFT_REPORT).
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import { headUrl } from "./head-url.ts";

const manifestPath = process.env.ORACLE_MANIFEST ?? join(import.meta.dirname, "manifest.json");
const contractPath = join(import.meta.dirname, "../contract/index.ts");
const FileEntry = z.object({
  name: z.string(),
  url: z.string(),
  cache: z.string(),
  sha256: z.string(),
});
const Manifest = z.object({ entries: z.array(z.looseObject({ kind: z.string() })) });

// The manifest is repo content, already path-checked by oracle:fetch in the same job.
const files = Manifest.parse(JSON.parse(await readFile(manifestPath, "utf8"))).entries.flatMap(
  (e) => (e.kind === "file" ? [FileEntry.parse(e)] : []),
);
const headDir = await mkdtemp(join(tmpdir(), "oracle-head-"));

const heads = await Promise.all(
  files.map(async (f) => {
    const res = await fetch(headUrl(f.url));
    if (res.status === 404) return { f, status: "gone" as const };
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${headUrl(f.url)}`);
    const body = Buffer.from(await res.arrayBuffer());
    await mkdir(dirname(join(headDir, f.cache)), { recursive: true });
    await writeFile(join(headDir, f.cache), body);
    const changed = createHash("sha256").update(body).digest("hex") !== f.sha256;
    return { f, status: changed ? ("changed" as const) : ("same" as const) };
  }),
);

const contract = await promisify(execFile)(
  process.execPath,
  ["--disable-warning=ExperimentalWarning", contractPath],
  { env: { ...process.env, ORACLE_CACHE_DIR: headDir, ORACLE_MANIFEST: manifestPath } },
).then(
  () => "",
  (e: { stderr?: string }) => {
    if (!e.stderr?.includes("contract FAILED")) throw e;
    return e.stderr.trim();
  },
);

const list = (status: "changed" | "gone") =>
  heads.filter((h) => h.status === status).map((h) => `- ${h.f.name} (${headUrl(h.f.url)})`);
const section = (title: string, lines: string[]) =>
  lines.length === 0 ? [] : ["", `## ${title} (${lines.length})`, ...lines];
const report = [
  "# Oracle drift report",
  "",
  `${files.length} pinned files compared with their upstream heads.`,
  ...section(
    "Registry fields missing at head",
    contract === ""
      ? []
      : contract
          .split("\n")
          .slice(1)
          .map((l) => `- ${l.trim()}`),
  ),
  ...section("Pinned files whose content changed at head", list("changed")),
  ...section("Pinned files gone at head", list("gone")),
  "",
].join("\n");

console.log(report);
if (process.env.DRIFT_REPORT) await writeFile(process.env.DRIFT_REPORT, report);
if (contract !== "") process.exitCode = 10;
