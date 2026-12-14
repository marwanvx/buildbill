import { setImmediate as nextTurn } from "node:timers/promises";
import { HttpResponse, http } from "msw";
import { expect, test } from "vitest";
import { createClient } from "../src/vercel/client.ts";
import { fetchBuilds, parseDeploymentBilling } from "../src/vercel/deployment.ts";
import { API, detailByUid, useMockApi } from "./harness.ts";

const api = useMockApi();
const client = createClient({ token: "t", baseUrl: API, sleep: async () => {} });

test("drift: wrong types become unavailable, unknown keys are kept at runtime", () => {
  const d = parseDeploymentBilling({
    duration: { timeToReady: 1000, cpuTimeForBilling: null },
    resourceConfig: "x",
    readyState: 7,
    ready: "soon",
    extra: true,
  });
  expect(d?.readyState).toBeUndefined();
  expect(d?.ready).toBeUndefined();
  expect(d?.duration?.timeToReady).toBe(1000);
  expect(d?.duration?.cpuTimeForBilling).toBeUndefined();
  expect(d?.resourceConfig).toBeUndefined();
  expect(d).toHaveProperty("extra", true);
});

test("an unregistered field is a type error", () => {
  const d = parseDeploymentBilling({});
  // @ts-expect-error "extra" is not a registered field
  expect(d?.extra).toBeUndefined();
});

test("fetchBuilds returns one Build per deployment, in input order, with list attribution, detail state and charge", async () => {
  api.use(detailByUid);
  const builds = await fetchBuilds({
    client,
    deployments: [
      { uid: "dpl_v0-web-no-billing", createdAt: 3, source: "v0-web" },
      {
        uid: "dpl_git-github-production",
        createdAt: 2,
        gitSource: { type: "github", ref: "main" },
      },
      { uid: "dpl_cli-staging-minimal", createdAt: 1, target: "staging" },
    ],
  });
  expect(builds.map((b) => b.uid)).toEqual([
    "dpl_v0-web-no-billing",
    "dpl_git-github-production",
    "dpl_cli-staging-minimal",
  ]);
  expect(builds[0]).toMatchObject({
    source: "v0-web",
    readyState: "ERROR",
    charge: { kind: "unavailable" },
  });
  expect(builds[0]?.machine).toBeUndefined();
  expect(builds[1]).toMatchObject({
    gitSource: { type: "github", ref: "main" },
    readyState: "READY",
    machine: { purchaseType: "standard", machineSelectionType: "fixed", cores: 4 },
    charge: { kind: "billed", cpuMs: 720_000 },
  });
  expect(builds[1]?.ready).toEqual(expect.any(Number));
  expect(builds[2]).toMatchObject({ target: "staging", charge: { kind: "unavailable" } });
});

test("an API error keeps the list attribution and marks the detail as failed", async () => {
  api.use(http.get(`${API}/v13/deployments/*`, () => new HttpResponse(null, { status: 404 })));
  const [build] = await fetchBuilds({
    client,
    deployments: [{ uid: "dpl_gone", createdAt: 1, name: "acme-web", target: null }],
  });
  expect(build).toEqual({
    uid: "dpl_gone",
    createdAt: 1,
    name: "acme-web",
    target: null,
    charge: { kind: "failed" },
  });
});

test.each([-1, 1.5, 1e300, "720000", null])(
  "cpuTimeForBilling %j is unavailable, never repaired",
  async (value) => {
    api.use(
      http.get(`${API}/v13/deployments/*`, () =>
        HttpResponse.json({ duration: { cpuTimeForBilling: value } }),
      ),
    );
    const [build] = await fetchBuilds({ client, deployments: [{ uid: "dpl_x", createdAt: 1 }] });
    expect(build?.charge).toEqual({ kind: "unavailable" });
  },
);

test("a zero cpuTimeForBilling is billed", async () => {
  api.use(
    http.get(`${API}/v13/deployments/*`, () =>
      HttpResponse.json({ duration: { cpuTimeForBilling: 0 } }),
    ),
  );
  const [build] = await fetchBuilds({ client, deployments: [{ uid: "dpl_x", createdAt: 1 }] });
  expect(build?.charge).toEqual({ kind: "billed", cpuMs: 0 });
});

test("a worker failure stops queued requests and late progress", async () => {
  let started = 0;
  let completed = 0;
  const result = fetchBuilds({
    deployments: Array.from({ length: 10 }, (_, i) => ({ uid: `dpl_${i}`, createdAt: i })),
    client: {
      async request() {
        if (++started === 1) throw new Error("worker failed");
        return new Promise((resolve) => setImmediate(resolve));
      },
    },
    onProgress: () => completed++,
  });
  await expect(result).rejects.toThrow("worker failed");
  await new Promise((resolve) => setImmediate(resolve));
  expect(started).toBe(4);
  expect(completed).toBe(0);
});

test.each([
  { first: 429, last: 500, stopped: false },
  { first: 500, last: 429, stopped: true },
])(
  "three details ending in $last after three $first responses set rate limit to $stopped",
  async ({ first, last, stopped }) => {
    const attempts = new Map<string, number>();
    let rateLimited = false;
    await fetchBuilds({
      client: createClient({
        token: "t",
        sleep: async () => {},
        fetch: async (url) => {
          const count = (attempts.get(String(url)) ?? 0) + 1;
          attempts.set(String(url), count);
          return new Response(null, { status: count === 4 ? last : first });
        },
      }),
      deployments: Array.from({ length: 3 }, (_, i) => ({ uid: `dpl_${i}`, createdAt: i })),
      onRateLimit: () => {
        rateLimited = true;
      },
    });
    expect(rateLimited).toBe(stopped);
  },
);

test("a fatal 401 aborts a sibling's backoff without another GET", async () => {
  let requests = 0;
  let siblingSignal: AbortSignal | null | undefined;
  const result = fetchBuilds({
    client: createClient({
      token: "t",
      retries: 1,
      fetch: async (url, init) => {
        requests++;
        if (String(url).endsWith("/dpl_retry")) {
          siblingSignal = init?.signal;
          return new Response(null, { status: 500 });
        }
        await nextTurn();
        return new Response(null, { status: 401 });
      },
      sleep: () => nextTurn(),
    }),
    deployments: [
      { uid: "dpl_retry", createdAt: 2 },
      { uid: "dpl_fatal", createdAt: 1 },
    ],
  });
  await expect(result).rejects.toMatchObject({ status: 401, path: "/v13/deployments/dpl_fatal" });
  await nextTurn();
  expect(requests).toBe(2);
  expect(siblingSignal?.aborted).toBe(true);
});
