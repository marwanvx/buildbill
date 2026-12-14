import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { createServer, type ServerResponse } from "node:http";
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

test("downloads six at once and reports checksum failures in manifest order", async () => {
  const dir = await mkdtemp(join(tmpdir(), "oracle-"));
  const manifest = join(dir, "manifest.json");
  const pending: ServerResponse[] = [];
  const batches: number[] = [];
  const server = createServer((_req, res) => {
    pending.push(res);
    // Give extra requests time to arrive, then answer in reverse manifest order.
    if (pending.length === 6 || batches.length > 0) {
      setTimeout(() => {
        batches.push(pending.length);
        pending.sort((a, b) => String(b.req.url).localeCompare(String(a.req.url)));
        for (const response of pending.splice(0)) response.end("wrong");
      }, 50);
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("expected TCP server");
    const entries = Array.from({ length: 7 }, (_, i) => ({
      name: String(i),
      kind: "file",
      url: `http://127.0.0.1:${address.port}/${i}`,
      cache: `${i}.txt`,
      sha256: "0".repeat(64),
    }));
    await writeFile(manifest, JSON.stringify({ version: 1, entries }));
    await expect(
      run(process.execPath, ["tools/oracle/fetch.ts"], {
        env: { ...process.env, ORACLE_MANIFEST: manifest, ORACLE_CACHE_DIR: dir },
        timeout: 3000,
      }),
    ).rejects.toMatchObject({
      code: 1,
      stderr: expect.stringMatching(
        /0.txt: download differs.*1.txt:.*2.txt:.*3.txt:.*4.txt:.*5.txt:.*6.txt:/s,
      ),
    });
    expect(batches).toEqual([6, 1]);
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
