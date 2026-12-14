import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HttpResponse, http, type RequestHandler } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, vi } from "vitest";
import { z } from "zod";
import { type CliDeps, main, useColor } from "../src/cli/main.ts";
import { type AuthDeps, globalConfigDir, systemDeps } from "../src/vercel/auth.ts";
import { isRecord } from "../tools/shared.ts";
import { API, fixtureBody } from "./fixture-api.ts";

export { API, detailByUid, fixtureBody, listEmpty, listPage, whoamiOk } from "./fixture-api.ts";

export { isRecord };

export function at(value: unknown, path: readonly string[]): unknown {
  let current = value;
  for (const key of path) {
    if (Array.isArray(current)) current = current[Number(key)];
    else if (isRecord(current)) current = current[key];
    else return undefined;
  }
  return current;
}

const VERSION = "1.2.3";

const [deploymentTemplate] = z
  .looseObject({ deployments: z.array(z.looseObject({})).min(1) })
  .parse(fixtureBody("list/page-1")).deployments;

// Fixture-derived: the first deployment of list/page-1 with only uid and createdAt changed, newest first from newestMs.
export function fixtureDeployment(uid: string, createdAt: number) {
  return { ...structuredClone(deploymentTemplate), uid, createdAt };
}

export function listOf(names: readonly string[], newestMs: number, base = API) {
  return http.get(`${base}/v7/deployments`, () =>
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
