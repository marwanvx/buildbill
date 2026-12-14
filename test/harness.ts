import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HttpResponse, http, type RequestHandler } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, vi } from "vitest";
import { z } from "zod";
import { type CliDeps, main, useColor } from "../src/cli/main.ts";
import { type AuthDeps, globalConfigDir, systemDeps } from "../src/vercel/auth.ts";

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export const API = "https://mock-vercel.test";
const VERSION = "1.2.3";

const fixtureFile = z.looseObject({ source: z.string(), body: z.json() });
export function fixtureBody(name: string) {
  const raw: unknown = JSON.parse(
    readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"),
  );
  return fixtureFile.parse(raw).body;
}

export const whoamiOk = http.get(`${API}/v2/user`, () =>
  HttpResponse.json(fixtureBody("user/whoami")),
);

export const listPage = (name: string) =>
  http.get(`${API}/v7/deployments`, () => HttpResponse.json(fixtureBody(name)));
export const listEmpty = listPage("list/empty");

// uid dpl_<name> is the detail body test/fixtures/inspect/<name>.json (as the list fixtures say).
export const detailByUid = http.get(`${API}/v13/deployments/:uid`, ({ params }) =>
  HttpResponse.json(fixtureBody(`inspect/${String(params.uid).replace(/^dpl_/, "")}`)),
);

// Fixture-derived: the first deployment of list/page-1 with only uid and createdAt changed, newest first from newestMs.
export function fixtureDeployment(uid: string, createdAt: number) {
  const [base] = z
    .looseObject({ deployments: z.array(z.looseObject({})).min(1) })
    .parse(fixtureBody("list/page-1")).deployments;
  return { ...base, uid, createdAt };
}

export function listOf(names: readonly string[], newestMs: number) {
  return http.get(`${API}/v7/deployments`, () =>
    HttpResponse.json({
      deployments: names.map((name, i) => fixtureDeployment(`dpl_${name}`, newestMs - i)),
      pagination: { count: names.length, next: null, prev: null },
    }),
  );
}

interface Seen {
  method: string;
  url: string;
  authorization: string | null;
}

// msw with onUnhandledFrame 'error': a request no handler serves fails the test, so nothing reaches the real Vercel.
export function useMockApi() {
  const server = setupServer();
  let seen: Seen[] = [];
  let unhandled: string[] = [];
  server.events.on("request:start", ({ request }) => {
    seen.push({
      method: request.method,
      url: request.url,
      authorization: request.headers.get("authorization"),
    });
  });
  server.events.on("request:unhandled", ({ request }) => {
    unhandled.push(`${request.method} ${request.url}`);
  });
  beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
  afterEach(() => {
    server.resetHandlers();
    const stray = unhandled;
    seen = [];
    unhandled = [];
    if (stray.length > 0) throw new Error(`requests no fixture serves: ${stray.join(", ")}`);
  });
  afterAll(() => server.close());
  return {
    use: (...handlers: RequestHandler[]) => server.use(...handlers),
    seen: () => seen,
  };
}

// A throwaway machine whose Vercel CLI auth.json (if any) and environment are exactly what the test says.
export function tempMachine(env: Record<string, string> = {}) {
  const dir = mkdtempSync(join(tmpdir(), "buildbill-"));
  const auth: AuthDeps = {
    ...systemDeps(),
    env: { XDG_DATA_HOME: dir, ...env },
    homedir: dir,
    keyring: async () => null,
  };
  return {
    auth,
    writeAuthJson(content: object) {
      const configDir = globalConfigDir(auth);
      mkdirSync(configDir, { recursive: true });
      writeFileSync(join(configDir, "auth.json"), JSON.stringify(content));
    },
    writeConfigJson(content: object) {
      const configDir = globalConfigDir(auth);
      mkdirSync(configDir, { recursive: true });
      writeFileSync(join(configDir, "config.json"), JSON.stringify(content));
    },
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
}

export interface Run {
  code: number;
  stdout: string;
  stderr: string;
  /** everything written through console.* while the CLI ran */
  consoleOutput: string;
}

export async function run(
  argv: string[],
  auth: AuthDeps,
  client: CliDeps["client"] = { sleep: async () => {} },
  now?: () => number,
  isTTY = false,
  stderrIsTTY = false,
): Promise<Run> {
  let stdout = "";
  let stderr = "";
  const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
    vi.spyOn(console, m).mockImplementation(() => {}),
  );
  try {
    const code = await main(argv, {
      version: VERSION,
      stderrIsTTY,
      color: useColor(isTTY, auth.env.NO_COLOR),
      stdout: (t) => {
        stdout += t;
      },
      stderr: (t) => {
        stderr += t;
      },
      auth,
      client,
      ...(now === undefined ? {} : { now }),
    });
    const consoleOutput = spies
      .flatMap((s) => s.mock.calls.flat())
      .map(String)
      .join("\n");
    return { code, stdout, stderr, consoleOutput };
  } finally {
    for (const s of spies) s.mockRestore();
  }
}
