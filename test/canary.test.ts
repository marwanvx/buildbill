import { randomUUID } from "node:crypto";
import { delay, HttpResponse, http, type RequestHandler } from "msw";
import { afterEach, describe, expect, test } from "vitest";
import type { CliDeps } from "../src/cli/main.ts";
import {
  API,
  detailByUid,
  listEmpty,
  listOf,
  listPage,
  run,
  tempMachine,
  useMockApi,
  whoamiOk,
} from "./harness.ts";

// Spec safe-access "Canary token": every command and error path, no output contains the token.
const CANARY = `bb_canary_${randomUUID()}`;
const api = useMockApi();
const now = Date.UTC(2020, 3, 1, 12);
const get = (resolver: Parameters<typeof http.get>[1]) => http.get(`${API}/v2/user`, resolver);

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const c of cleanups.splice(0)) c();
});

const sources = {
  VERCEL_TOKEN: () => {
    const m = tempMachine({ VERCEL_TOKEN: CANARY });
    cleanups.push(m.cleanup);
    return m;
  },
  "the Vercel CLI auth.json": () => {
    const m = tempMachine();
    cleanups.push(m.cleanup);
    m.writeAuthJson({ token: CANARY });
    return m;
  },
};

type Case = {
  name: string;
  argv: string[];
  handler?: RequestHandler | RequestHandler[];
  code: number;
  client?: CliDeps["client"];
};
const noSleep = async () => {};
const cases: Case[] = [
  { name: "--help", argv: ["--help"], code: 0 },
  { name: "--version", argv: ["--version"], code: 0 },
  { name: "success", argv: ["--api", API], handler: whoamiOk, code: 0 },
  {
    name: "HTTP 401",
    argv: ["--api", API],
    handler: get(() => new HttpResponse(null, { status: 401 })),
    code: 1,
  },
  {
    name: "HTTP 403",
    argv: ["--api", API],
    handler: get(() => new HttpResponse(null, { status: 403 })),
    code: 1,
  },
  {
    name: "HTTP 429 until the retries run out",
    argv: ["--api", API],
    handler: get(() => new HttpResponse(null, { status: 429, headers: { "retry-after": "1" } })),
    code: 1,
  },
  {
    name: "HTTP 503",
    argv: ["--api", API],
    handler: get(() => new HttpResponse(null, { status: 503 })),
    code: 1,
  },
  {
    name: "timeout",
    argv: ["--api", API],
    handler: get(async () => {
      await delay(300);
      return HttpResponse.json({});
    }),
    code: 1,
    client: { sleep: noSleep, timeoutMs: 20 },
  },
  {
    name: "network error",
    argv: ["--api", API],
    handler: get(() => HttpResponse.error()),
    code: 1,
  },
  {
    name: "response that is not JSON",
    argv: ["--api", API],
    handler: get(() => new HttpResponse("<html>")),
    code: 1,
  },
  {
    name: "JSON of the wrong shape",
    argv: ["--api", API],
    handler: get(() => HttpResponse.json({ user: 5 })),
    code: 0,
  },
  {
    name: "--team slug with a 403 on the list",
    argv: ["--api", API, "--team", "acme"],
    handler: http.get(`${API}/v7/deployments`, () => new HttpResponse(null, { status: 403 })),
    code: 1,
  },
  {
    name: "--team id with a 404 on the list",
    argv: ["--api", API, "--team", "team_x"],
    handler: http.get(`${API}/v7/deployments`, () => new HttpResponse(null, { status: 404 })),
    code: 1,
  },
  {
    name: "--team carrying the token with a 403 on the list",
    argv: ["--api", API, "--team", CANARY],
    handler: http.get(`${API}/v7/deployments`, () => new HttpResponse(null, { status: 403 })),
    code: 1,
  },
  {
    name: "success with a detail fetch per deployment",
    argv: ["--api", API, "--team", "acme"],
    handler: listOf(["elastic-12-cores", "seconds-no-billing"], now),
    code: 0,
  },
  {
    name: "detail requests that keep failing",
    argv: ["--api", API, "--team", "acme"],
    handler: [
      listOf(["elastic-12-cores", "seconds-no-billing"], now),
      http.get(`${API}/v13/deployments/:uid`, () => new HttpResponse(null, { status: 503 })),
    ],
    code: 0,
  },
  {
    name: "unexpected deployment list shape",
    argv: ["--api", API, "--team", "acme"],
    handler: listPage("user/whoami"),
    code: 1,
  },
  { name: "empty team", argv: ["--team", ""], code: 2 },
  { name: "invalid date carrying the token", argv: ["--since", CANARY], code: 2 },
  { name: "unknown flag", argv: ["--bogus"], code: 2 },
  { name: "unknown flag carrying the token", argv: [`--bogus=${CANARY}`], code: 2 },
  { name: "positional argument carrying the token", argv: [CANARY], code: 2 },
  { name: "--token flag carrying the token", argv: ["--token", CANARY], code: 2 },
  { name: "--token=value carrying the token", argv: [`--token=${CANARY}`], code: 2 },
  { name: "--api carrying the token in its value", argv: ["--api", CANARY], code: 2 },
];

describe.each([
  { mode: "terminal", flags: [] },
  { mode: "JSON", flags: ["--json"] },
  { mode: "redacted terminal", flags: ["--redact"] },
  { mode: "redacted JSON", flags: ["--json", "--redact"] },
])("$mode", ({ flags }) => {
  async function check(
    code: number,
    argv: string[],
    auth: CliDeps["auth"],
    client?: CliDeps["client"],
  ) {
    const result = await run([...flags, ...argv], auth, client, () => now);
    expect(result.code).toBe(code);
    for (const [where, text] of Object.entries(result)) {
      if (typeof text === "string") expect(text, where).not.toContain(CANARY);
    }
    if (code !== 0 && flags.includes("--json")) expect(result.stdout).toBe("");
    // A --team value is intentionally sent as the slug, even in the misplaced-token case.
    for (const s of api.seen()) {
      const url = new URL(s.url);
      url.searchParams.delete("slug");
      expect(url.href).not.toContain(CANARY);
    }
    return result;
  }

  describe.each(Object.entries(sources))("token from %s", (_source, machine) => {
    test.each(cases)("$name: exit code, and the canary appears nowhere", async (c) => {
      api.use(listEmpty, detailByUid);
      if (c.handler) api.use(...[c.handler].flat());
      await check(c.code, c.argv, machine().auth, c.client);
    });

    test("success with the full report: breakdowns, waste signals, machine switches", async () => {
      api.use(listPage("list/attribution"), detailByUid);
      const result = await check(0, ["--api", API, "--team", "acme"], machine().auth);
      if (flags.includes("--json")) {
        expect(JSON.parse(result.stdout)).toMatchObject({ machineSwitches: [{ elastic: false }] });
      } else {
        expect(result.stdout).toContain("8 vCPU to standard, 4 vCPU");
      }
    });

    test("success: the mock saw the token as a Bearer header", async () => {
      api.use(whoamiOk, listEmpty);
      await check(0, ["--api", API], machine().auth);
      expect(api.seen().map((s) => s.authorization)).toEqual([
        `Bearer ${CANARY}`,
        `Bearer ${CANARY}`,
      ]);
    });
  });

  test("missing credentials", async () => {
    const m = tempMachine();
    cleanups.push(m.cleanup);
    await check(2, ["--api", API], m.auth);
  });

  test("an expired auth.json token is never printed", async () => {
    const m = tempMachine();
    cleanups.push(m.cleanup);
    m.writeAuthJson({ token: CANARY, expiresAt: 1 });
    await check(2, ["--api", API], m.auth);
  });

  test("an error thrown by the client is reported by name only", async () => {
    const m = sources.VERCEL_TOKEN();
    api.use(get(() => new HttpResponse(null, { status: 429, headers: { "retry-after": "1" } })));
    const r = await check(1, ["--api", API], m.auth, {
      sleep: async () => {
        throw new Error(`leaks ${CANARY}`);
      },
    });
    expect(r.stderr).toContain("unexpected error (Error)");
  });
});
