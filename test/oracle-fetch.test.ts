import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { expect, test } from "vitest";

const run = promisify(execFile);

async function fetchWith(cached: string, expectedBody: string) {
  const dir = await mkdtemp(join(tmpdir(), "oracle-"));
  const manifest = join(dir, "manifest.json");
  await mkdir(join(dir, "cache"));
  await writeFile(join(dir, "cache", "a.txt"), cached);
  const sha256 = createHash("sha256").update(expectedBody).digest("hex");
  // The url is unreachable on purpose: a cached file must be verified without any download.
  const entry = { name: "t", kind: "file", url: "http://127.0.0.1:9/a", cache: "a.txt", sha256 };
  await writeFile(manifest, JSON.stringify({ version: 1, entries: [entry] }));
  return run(process.execPath, ["tools/oracle/fetch.ts"], {
    env: { ...process.env, ORACLE_MANIFEST: manifest, ORACLE_CACHE_DIR: join(dir, "cache") },
  });
}

test("a cached file that matches its sha256 passes without network", async () => {
  const { stdout } = await fetchWith("one", "one");
  expect(stdout).toContain("1 files verified");
});

test("a changed byte fails, exits non-zero and names the file", async () => {
  const err = await fetchWith("0ne", "one").then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(err).toMatchObject({
    code: 1,
    stderr: expect.stringContaining("a.txt: cached file differs"),
  });
});

test("--pin replaces stale cached bytes before hashing an unpinned file", async () => {
  const dir = await mkdtemp(join(tmpdir(), "oracle-"));
  const manifest = join(dir, "manifest.json");
  const entry = {
    name: "t",
    kind: "file",
    url: "data:text/plain,fresh",
    cache: "a.txt",
    sha256: "",
  };
  await writeFile(manifest, JSON.stringify({ version: 1, entries: [entry] }));
  await writeFile(join(dir, entry.cache), "stale");
  await run(process.execPath, ["tools/oracle/fetch.ts", "--pin"], {
    env: { ...process.env, ORACLE_MANIFEST: manifest, ORACLE_CACHE_DIR: dir },
  });
  expect(await readFile(join(dir, entry.cache), "utf8")).toBe("fresh");
  expect(JSON.parse(await readFile(manifest, "utf8"))).toMatchObject({
    entries: [{ sha256: createHash("sha256").update("fresh").digest("hex") }],
  });
});
