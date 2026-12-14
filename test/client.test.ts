import { expect, test, vi } from "vitest";
import { createClient, type Fetch, VercelApiError } from "../src/vercel/client.ts";

const CANARY = "tok_CANARY_9f3a7c";
const json = (body: unknown, init?: ResponseInit) => Response.json(body, init);

function setup(
  responses: (Response | Error)[],
  extra: { timeoutMs?: number; teamId?: string; retries?: number } = {},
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

test.each(["https://evil.example/x", "//evil.example/x", "/\\evil.test/x", "v2/user"])(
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

const status = (code: number, retryAfter?: string) =>
  new Response("x", {
    status: code,
    ...(retryAfter === undefined ? {} : { headers: { "retry-after": retryAfter } }),
  });

test("503 then 200 succeeds on the second attempt after one backoff", async () => {
  const { client, fetchSpy, sleeps } = setup([status(503), json({ ok: 1 })]);
  expect(await client.request("GET", "/v2/user")).toEqual({ ok: 1 });
  expect(fetchSpy).toHaveBeenCalledTimes(2);
  expect(sleeps).toEqual([1_000]);
});

test("500 every time fails after 4 attempts naming HTTP 500, backing off 1 s, 2 s, 4 s", async () => {
  const { client, fetchSpy, sleeps } = setup([500, 500, 500, 500, 500].map((c) => status(c)));
  const err = await failure(client.request("GET", "/v2/user"));
  expect([err.kind, err.status]).toEqual(["http", 500]);
  expect(err.message).toBe("GET /v2/user failed: http 500");
  expect(fetchSpy).toHaveBeenCalledTimes(4);
  expect(sleeps).toEqual([1_000, 2_000, 4_000]);
});

test.each([400, 401, 403, 404, 409])("%i fails at once with no retry", async (code) => {
  const { client, fetchSpy, sleeps } = setup([status(code), json({})]);
  expect((await failure(client.request("GET", "/v2/user"))).status).toBe(code);
  expect(fetchSpy).toHaveBeenCalledTimes(1);
  expect(sleeps).toEqual([]);
});

test("a network error is retried after a backoff", async () => {
  const { client, fetchSpy, sleeps } = setup([new TypeError("fetch failed"), json({ ok: 1 })]);
  expect(await client.request("GET", "/v2/user")).toEqual({ ok: 1 });
  expect(fetchSpy).toHaveBeenCalledTimes(2);
  expect(sleeps).toEqual([1_000]);
});

test("a network error every time fails after 4 attempts", async () => {
  const { client, fetchSpy } = setup(
    Array.from({ length: 4 }, () => new TypeError("fetch failed")),
  );
  expect((await failure(client.request("GET", "/v2/user"))).kind).toBe("network");
  expect(fetchSpy).toHaveBeenCalledTimes(4);
});

test("the most frequent failure is the one reported, a tie goes to the latest (async-retry mainError)", async () => {
  const { client } = setup([status(503), status(500), status(500), status(503)]);
  expect((await failure(client.request("GET", "/v2/user"))).status).toBe(503);
  const tie = setup([status(500), status(503), status(500), status(503)]);
  expect((await failure(tie.client.request("GET", "/v2/user"))).status).toBe(503);
});

test.each([429, 503])(
  "%i with Retry-After waits Retry-After plus skew, then the backoff, then succeeds",
  async (code) => {
    const { client, fetchSpy, sleeps } = setup([status(code, "60"), json({ ok: 1 })]);
    expect(await client.request("GET", "/v6/deployments")).toEqual({ ok: 1 });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(sleeps).toEqual([60_000 + 15_000, 1_000]);
  },
);

test.each([
  ["429 without Retry-After", status(429), [15_000, 1_000]],
  ["429 with an unreadable Retry-After", status(429, "soon"), [15_000, 1_000]],
  ["429 with Retry-After 0", status(429, "0"), [15_000, 1_000]],
  ["429 with fractional seconds", status(429, "1.5"), [16_500, 1_000]],
  ["503 without Retry-After", status(503), [1_000]],
  ["503 with an unreadable Retry-After", status(503, "soon"), [1_000]],
])("%s", async (_name, res, expected) => {
  const { client, sleeps } = setup([res, json({})]);
  await client.request("GET", "/v2/user");
  expect(sleeps).toEqual(expected);
});

test("Retry-After as an HTTP date waits until then, a past date waits only the skew", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const future = setup([status(429, "Thu, 01 Jan 2026 00:00:10 GMT"), json({})]);
    await future.client.request("GET", "/v2/user");
    expect(future.sleeps).toEqual([10_000 + 15_000, 1_000]);
    const past = setup([status(429, "Wed, 31 Dec 2025 23:00:00 GMT"), json({})]);
    await past.client.request("GET", "/v2/user");
    expect(past.sleeps).toEqual([15_000, 1_000]);
  } finally {
    vi.useRealTimers();
  }
});

test("429 keeps failing: 4 attempts, then the error carries the status", async () => {
  const { client, fetchSpy, sleeps } = setup([1, 2, 3, 4].map(() => status(429, "1")));
  const err = await failure(client.request("GET", "/v6/deployments"));
  expect([err.kind, err.status]).toEqual(["http", 429]);
  expect(fetchSpy).toHaveBeenCalledTimes(4);
  expect(sleeps).toEqual([16_000, 1_000, 16_000, 2_000, 16_000, 4_000]);
});

test.each([429, 503])("%i asking for more than 5 minutes fails at once", async (code) => {
  const { client, fetchSpy, sleeps } = setup([status(code, "301"), json({})]);
  expect((await failure(client.request("GET", "/v2/user"))).status).toBe(code);
  expect(fetchSpy).toHaveBeenCalledTimes(1);
  expect(sleeps).toEqual([]);
});

test.each([429, 503])("%i with retries: 0 does not wait for Retry-After", async (code) => {
  const { client, fetchSpy, sleeps } = setup([status(code, "60")], { retries: 0 });
  expect((await failure(client.request("GET", "/v1/no-retry"))).status).toBe(code);
  expect(fetchSpy).toHaveBeenCalledTimes(1);
  expect(sleeps).toEqual([]);
});

// Ported from cli/test/unit/util/client.test.ts "does not retry a request aborted via its signal" (TimeoutError as well as AbortError).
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

test("a dropped 200 response body retries like a network failure", async () => {
  const dropped = new Response(
    new ReadableStream({
      start(controller) {
        controller.error(new TypeError("connection closed"));
      },
    }),
  );
  const { client, sleeps } = setup([dropped, json({ ok: 1 })]);
  expect(await client.request("GET", "/v2/user")).toEqual({ ok: 1 });
  expect(sleeps).toEqual([1_000]);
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
    const err = await failure(client.request("GET", "/v2/user?token=x"));
    const seen = [err.message, err.stack ?? "", JSON.stringify(err), String(err.cause ?? "")].join(
      "\n",
    );
    expect(seen).not.toContain(CANARY);
    expect(err.path).toBe("/v2/user");
  }
});
