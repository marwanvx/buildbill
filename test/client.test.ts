import { expect, test, vi } from "vitest";
import { createClient, type Fetch, VercelApiError } from "../src/vercel/client.ts";

const CANARY = "tok_CANARY_9f3a7c";
const json = (body: unknown, init?: ResponseInit) => Response.json(body, init);
const limited = (retryAfter?: string) =>
  new Response("slow down", {
    status: 429,
    ...(retryAfter === undefined ? {} : { headers: { "retry-after": retryAfter } }),
  });

function setup(
  responses: (Response | Error)[],
  extra: { timeoutMs?: number; teamId?: string } = {},
) {
  const queue = [...responses];
  const fetchSpy = vi.fn<Fetch>(async () => {
    const next = queue.shift();
    if (next === undefined) throw new Error("no response queued");
    if (next instanceof Error) throw next;
    return next;
  });
  const sleeps: number[] = [];
  const client = createClient({
    token: CANARY,
    fetch: fetchSpy,
    sleep: async (ms) => {
      sleeps.push(ms);
    },
    random: () => 0.5,
    ...extra,
  });
  return { client, fetchSpy, sleeps };
}

async function failure(p: Promise<unknown>): Promise<VercelApiError> {
  const err = await p.then(
    () => undefined,
    (e: unknown) => e,
  );
  if (!(err instanceof VercelApiError)) throw new Error("expected a VercelApiError");
  return err;
}

test.each(["POST", "PUT", "PATCH", "DELETE", "HEAD", "get"])(
  "%s throws before any network call",
  async (method) => {
    const { client, fetchSpy } = setup([json({})]);
    const err = await failure(client.request(method, "/v2/user"));
    expect(err.kind).toBe("method");
    expect(fetchSpy).not.toHaveBeenCalled();
  },
);

test.each(["https://evil.example/x", "//evil.example/x", "v2/user"])(
  "path %s never reaches fetch",
  async (path) => {
    const { client, fetchSpy } = setup([json({})]);
    expect((await failure(client.request("GET", path))).kind).toBe("path");
    expect(fetchSpy).not.toHaveBeenCalled();
  },
);

test("sends GET with the bearer token, team and a timeout signal", async () => {
  const { client, fetchSpy } = setup([json({ ok: 1 })], { teamId: "team_1" });
  expect(await client.request("GET", "/v13/deployments/x?a=b")).toEqual({ ok: 1 });
  const [url, init] = fetchSpy.mock.calls[0] ?? [];
  expect(String(url)).toBe("https://api.vercel.com/v13/deployments/x?a=b&teamId=team_1");
  expect(init?.method).toBe("GET");
  expect(new Headers(init?.headers).get("authorization")).toBe(`Bearer ${CANARY}`);
  expect(init?.signal).toBeInstanceOf(AbortSignal);
});

test("an explicit teamId in the path wins", async () => {
  const { client, fetchSpy } = setup([json({})], { teamId: "team_cfg" });
  await client.request("GET", "/v9/projects?teamId=team_explicit");
  expect(String(fetchSpy.mock.calls[0]?.[0])).toContain("teamId=team_explicit");
  expect(String(fetchSpy.mock.calls[0]?.[0])).not.toContain("team_cfg");
});

test("429 with Retry-After waits Retry-After plus skew, then succeeds", async () => {
  const { client, fetchSpy, sleeps } = setup([limited("60"), json({ ok: 1 })]);
  expect(await client.request("GET", "/v6/deployments")).toEqual({ ok: 1 });
  expect(fetchSpy).toHaveBeenCalledTimes(2);
  expect(sleeps).toEqual([60_000 + 15_000]);
});

test("429 keeps failing: 4 attempts, then the error carries the status", async () => {
  const { client, fetchSpy, sleeps } = setup([
    limited("1"),
    limited("1"),
    limited("1"),
    limited("1"),
  ]);
  const err = await failure(client.request("GET", "/v6/deployments"));
  expect([err.kind, err.status]).toEqual(["http", 429]);
  expect(fetchSpy).toHaveBeenCalledTimes(4);
  expect(sleeps).toHaveLength(3);
});

test.each([
  ["429 without Retry-After", limited()],
  ["429 with an unreadable Retry-After", limited("soon")],
  ["429 asking for more than 5 minutes", limited("301")],
  ["404", new Response("nope", { status: 404 })],
  ["500", new Response("boom", { status: 500 })],
])("%s is not retried", async (_name, res) => {
  const { client, fetchSpy, sleeps } = setup([res, json({})]);
  await failure(client.request("GET", "/v2/user"));
  expect(fetchSpy).toHaveBeenCalledTimes(1);
  expect(sleeps).toEqual([]);
});

test("a request that outlives timeoutMs is aborted by its signal and not retried", async () => {
  const fetchSpy = vi.fn<Fetch>(
    (_url, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      }),
  );
  const client = createClient({ token: CANARY, fetch: fetchSpy, timeoutMs: 20 });
  const err = await failure(client.request("GET", "/v2/user"));
  expect(err.kind).toBe("timeout");
  expect(fetchSpy).toHaveBeenCalledTimes(1);
});

test("a non-JSON 200 is an invalid-json error", async () => {
  const { client } = setup([new Response("<html>", { status: 200 })]);
  expect((await failure(client.request("GET", "/v2/user"))).kind).toBe("invalid-json");
});

test("no error ever contains the token, whatever the failure echoes", async () => {
  const echoes = [
    new Error(`connect ECONNREFUSED Bearer ${CANARY}`),
    Object.assign(new Error(CANARY), { name: "TimeoutError" }),
    new Response(`bad token ${CANARY}`, { status: 401, headers: { "x-echo": CANARY } }),
    new Response(CANARY, { status: 200 }),
  ];
  for (const echo of echoes) {
    const { client } = setup([echo]);
    const err = await failure(client.request("GET", `/v2/user?token=${"x"}`));
    const seen = [err.message, err.stack ?? "", JSON.stringify(err), String(err.cause ?? "")].join(
      "\n",
    );
    expect(seen).not.toContain(CANARY);
    expect(err.path).toBe("/v2/user");
  }
});
