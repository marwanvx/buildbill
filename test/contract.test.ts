import { execFile } from "node:child_process";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { expect, test } from "vitest";

const run = promisify(execFile);
const OPENAPI = "openapi:vercel-spec.json";
const GET = "/v13/deployments/{idOrUrl}";
const LIST = "/v7/deployments";
const registry = (...fields: object[]) => `export const FIELDS = ${JSON.stringify(fields)};\n`;
const duration = { path: "duration", source: OPENAPI, get: GET };

// Plants a repo tree (relative path -> content); the pinned oracle cache stays the real one (needs pnpm oracle:fetch).
async function contract(tree: Record<string, string> = {}) {
  const env: Record<string, string> = {
    ...process.env,
    NAPI_RS_FORCE_WASI: process.env.NAPI_RS_FORCE_WASI ?? "true",
  };
  const args = ["--disable-warning=ExperimentalWarning", "tools/contract/index.ts"];
  if (Object.keys(tree).length > 0) {
    const root = await mkdtemp(join(tmpdir(), "contract-"));
    if (!("test/fixtures" in tree)) await mkdir(join(root, "test/fixtures"), { recursive: true });
    for (const [rel, body] of Object.entries(tree)) {
      await mkdir(dirname(join(root, rel)), { recursive: true });
      await writeFile(join(root, rel), body);
    }
    env.CONTRACT_ROOT = root;
  }
  return run(process.execPath, args, { env }).then(
    (r) => ({ code: 0, out: r.stdout + r.stderr }),
    (e: { code: number; stdout: string; stderr: string }) => ({
      code: e.code,
      out: e.stdout + e.stderr,
    }),
  );
}

test("the real repo passes", async () => {
  const r = await contract();
  expect(r).toMatchObject({ code: 0, out: expect.stringContaining("contract ok") });
});

test("unregistered field read: exits non-zero naming file, line and field", async () => {
  const r = await contract({
    "src/vercel/fields.ts": registry(duration, {
      path: "duration.timeToReady",
      source: OPENAPI,
      get: GET,
    }),
    "src/vercel/bad.ts":
      "const s = z.object({\n  duration: z.object({\n    ghost: z.number(),\n  }),\n});\n",
  });
  expect(r.code).toBe(1);
  expect(r.out).toContain(
    'src/vercel/bad.ts:3: field "duration.ghost" is not in the field registry',
  );
});

test("registry entry missing from its source: exits non-zero naming entry and source", async () => {
  const r = await contract({
    "src/vercel/fields.ts": registry(duration, {
      path: "duration.noSuchField",
      source: OPENAPI,
      get: GET,
    }),
  });
  expect(r.code).toBe(1);
  expect(r.out).toContain(`registry entry "duration.noSuchField" is not in its source ${OPENAPI}`);
});

test("array response: fields are resolved through items", async () => {
  const r = await contract({
    "src/vercel/fields.ts": registry({ path: "deployments.uid", source: OPENAPI, get: LIST }),
  });
  expect(r).toMatchObject({ code: 0, out: expect.stringContaining("contract ok") });
});

test("planted field under an array: exits non-zero naming the field", async () => {
  const r = await contract({
    "src/vercel/fields.ts": registry({ path: "deployments.nope", source: OPENAPI, get: LIST }),
  });
  expect(r.code).toBe(1);
  expect(r.out).toContain(`registry entry "deployments.nope" is not in its source ${OPENAPI}`);
});

test("a path through a oneOf (gitSource variants) resolves when any variant has it, and a planted one fails", async () => {
  const ok = await contract({
    "src/vercel/fields.ts": registry(
      { path: "deployments.gitSource.ref", source: OPENAPI, get: LIST },
      { path: "deployments.gitSource.type", source: OPENAPI, get: LIST },
    ),
  });
  expect(ok).toMatchObject({ code: 0, out: expect.stringContaining("contract ok") });
  const bad = await contract({
    "src/vercel/fields.ts": registry({
      path: "deployments.gitSource.nope",
      source: OPENAPI,
      get: LIST,
    }),
  });
  expect(bad.code).toBe(1);
  expect(bad.out).toContain(`registry entry "deployments.gitSource.nope" is not in its source`);
});

test("registry entry missing from a CLI source: exits non-zero naming entry and source", async () => {
  const cli = "vercel-cli:cli/src/commands/inspect/index.ts";
  const r = await contract({
    "src/vercel/fields.ts": registry({ path: "duration.noSuchField", source: cli }),
  });
  expect(r.code).toBe(1);
  expect(r.out).toContain(`registry entry "duration.noSuchField" is not in its source ${cli}`);
});

test("unsourced fixture: exits non-zero naming the fixture", async () => {
  const r = await contract({
    "src/vercel/fields.ts": registry(duration),
    "test/fixtures/sourced.json": JSON.stringify({ source: OPENAPI, body: {} }),
    "test/fixtures/anchored.json": JSON.stringify({ source: `${OPENAPI}#a test name`, body: {} }),
    "test/fixtures/unknown-entry.json": JSON.stringify({ source: "nope#a test name", body: {} }),
    "test/fixtures/unsourced.json": JSON.stringify({ duration: {} }),
  });
  expect(r.code).toBe(1);
  expect(r.out).toContain("test/fixtures/unsourced.json: fixture does not name its oracle source");
  expect(r.out).toContain("test/fixtures/unknown-entry.json: fixture does not name");
  expect(r.out).not.toContain("test/fixtures/sourced.json");
  expect(r.out).not.toContain("test/fixtures/anchored.json");
});

test("an unreadable fixture directory fails the contract", async () => {
  const r = await contract({
    "src/vercel/fields.ts": registry(duration),
    "test/fixtures": "not a directory",
  });
  expect(r.code).not.toBe(0);
  expect(r.out).toContain("fixtures");
  expect(r.out).not.toContain("contract ok");
});
