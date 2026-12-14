import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { headUrl } from "../tools/oracle/head-url.ts";

const run = promisify(execFile);
const SPEC = "openapi:vercel-spec.json";
const GET = "/v13/deployments/{idOrUrl}";
const spec = (...props: string[]) =>
  JSON.stringify({
    paths: {
      [GET]: {
        get: {
          responses: {
            "200": {
              content: {
                "application/json": {
                  schema: { properties: Object.fromEntries(props.map((p) => [p, {}])) },
                },
              },
            },
          },
        },
      },
    },
  });

const pinned = spec("duration");
const heads = new Map<string, { status: number; body: string }>();
const server = createServer((req, res) => {
  const head = heads.get(req.url ?? "");
  res.statusCode = head?.status ?? 404;
  res.end(head?.body ?? "");
});
let base = "";
beforeAll(async () => {
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const addr = server.address();
  base = typeof addr === "object" && addr !== null ? `http://127.0.0.1:${addr.port}` : "";
});
afterAll(() => server.close());

async function drift(head: { status: number; body: string }, extraSource = false) {
  heads.set("/spec.json", head);
  const dir = await mkdtemp(join(tmpdir(), "drift-"));
  const entry = {
    name: SPEC,
    kind: "file",
    url: `${base}/spec.json`,
    cache: "openapi/vercel-spec.json",
    sha256: createHash("sha256").update(pinned).digest("hex"),
  };
  const entries = [entry];
  if (extraSource)
    entries.push({ ...entry, name: "unused", url: `${base}/unused`, cache: "unused" });
  await writeFile(join(dir, "manifest.json"), JSON.stringify({ version: 1, entries }));
  await mkdir(join(dir, "src/vercel"), { recursive: true });
  await mkdir(join(dir, "test/fixtures"), { recursive: true });
  await writeFile(
    join(dir, "src/vercel/fields.ts"),
    `export const FIELDS = ${JSON.stringify([{ path: "duration", source: SPEC, get: GET }])};\n`,
  );
  return run(process.execPath, ["tools/oracle/drift.ts"], {
    env: {
      ...process.env,
      NAPI_RS_FORCE_WASI: process.env.NAPI_RS_FORCE_WASI ?? "true",
      ORACLE_MANIFEST: join(dir, "manifest.json"),
      CONTRACT_ROOT: dir,
    },
  }).then(
    (r) => ({ code: 0, out: r.stdout }),
    (e: { code: number; stdout: string; stderr: string }) => ({
      code: e.code,
      out: e.stdout + e.stderr,
    }),
  );
}

describe("oracle drift", () => {
  test("head equals the pin: exit 0, nothing listed", async () => {
    const r = await drift({ status: 200, body: pinned });
    expect(r.code).toBe(0);
    expect(r.out).not.toContain("##");
  });

  test("head changed but the field is still there: exit 0, file listed as changed", async () => {
    const r = await drift({ status: 200, body: spec("duration", "extra") });
    expect(r.code).toBe(0);
    expect(r.out).toContain("## Pinned files whose content changed at head (1)");
    expect(r.out).toContain(SPEC);
    expect(r.out).not.toContain("Registry fields missing");
  });

  test("a registry field removed at head: exit 10 naming the field and its source", async () => {
    const r = await drift({ status: 200, body: spec("other") });
    expect(r.code).toBe(10);
    expect(r.out).toContain("## Registry fields missing at head (1)");
    expect(r.out).toContain(`registry entry "duration" is not in its source ${SPEC}`);
  });

  test("a source file gone at head: exit 10, file listed as gone", async () => {
    const r = await drift({ status: 404, body: "" });
    expect(r.code).toBe(10);
    expect(r.out).toContain("## Pinned files gone at head (1)");
    expect(r.out).toContain(`source file openapi/vercel-spec.json is missing`);
  });

  test("an unreferenced source gone at head exits 10", async () => {
    const r = await drift({ status: 200, body: pinned }, true);
    expect(r.out).toContain("- unused");
    expect(r.out).not.toContain("Registry fields missing");
    expect(r.code).toBe(10);
  });

  test("a server error is an error, not drift", async () => {
    const r = await drift({ status: 503, body: "" });
    expect(r.code).toBe(1);
    expect(r.out).toContain("HTTP 503");
  });
});

test("head URLs: GitHub raw commit becomes HEAD, jsDelivr version becomes latest, others stay", () => {
  const sha = "155eacfa16840e68ae54bc50ee72fc8e16733857";
  expect(
    headUrl(`https://raw.githubusercontent.com/vercel/vercel/${sha}/packages/cli/src/index.ts`),
  ).toBe("https://raw.githubusercontent.com/vercel/vercel/HEAD/packages/cli/src/index.ts");
  expect(headUrl("https://cdn.jsdelivr.net/npm/xdg-portable@7.3.0/src/lib/index.js")).toBe(
    "https://cdn.jsdelivr.net/npm/xdg-portable/src/lib/index.js",
  );
  expect(headUrl("https://cdn.jsdelivr.net/npm/@scope/pkg@1.0.0/a.js")).toBe(
    "https://cdn.jsdelivr.net/npm/@scope/pkg/a.js",
  );
  expect(headUrl("http://127.0.0.1:9/a")).toBe("http://127.0.0.1:9/a");
});
