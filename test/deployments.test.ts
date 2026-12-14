import { readdirSync } from "node:fs";
import fc from "fast-check";
import { HttpResponse, http, type JsonBodyType } from "msw";
import { describe, expect, test } from "vitest";
import { z } from "zod";
import { chargeOf, coverageOf } from "../src/model/build.ts";
import { toJson } from "../src/report/json.ts";
import { reportOf } from "../src/report/report.ts";
import { renderReport } from "../src/report/terminal.ts";
import { createClient } from "../src/vercel/client.ts";
import { fetchBuilds } from "../src/vercel/deployment.ts";
import { DeploymentListError, listDeployments } from "../src/vercel/deployments.ts";
import { API, detailByUid, fixtureBody, fixtureDeployment, useMockApi } from "./harness.ts";

const api = useMockApi();

// The window the list fixtures (all created in March 2020, except one in February) are read through.
const SINCE = Date.UTC(2020, 2, 1);
const UNTIL = Date.UTC(2020, 2, 31, 23, 59, 59, 999);
const FIRST_UNTIL = UNTIL + 1;

function list(sleeps: number[] = [], sinceMs = SINCE) {
  return listDeployments({
    client: createClient({ token: "t", baseUrl: API, sleep: async () => {} }),
    sinceMs,
    untilMs: UNTIL,
    sleep: async (ms) => {
      sleeps.push(ms);
    },
  });
}

const listUrl = (until: number) =>
  `${API}/v7/deployments?limit=100&since=${SINCE - 1}&until=${until}`;

// Serves the page whose request carries that `until`, as the real API serves the page that ends there.
function serve(pages: Record<string, JsonBodyType>) {
  return http.get(`${API}/v7/deployments`, ({ request }) =>
    HttpResponse.json(pages[new URL(request.url).searchParams.get("until") ?? ""]),
  );
}

describe("Three pages", () => {
  test("requests three pages, each next one with until = the previous pagination.next, pausing 100 ms between", async () => {
    api.use(
      serve({
        [FIRST_UNTIL]: fixtureBody("list/page-1"),
        1584722246178: fixtureBody("list/page-2"),
        1584722236178: fixtureBody("list/page-3"),
      }),
    );
    const sleeps: number[] = [];
    const result = await list(sleeps);
    expect(result.deployments.map((d) => d.uid)).toEqual([
      "dpl_elastic-12-cores",
      "dpl_refreshed-4-cores",
      "dpl_seconds-no-billing",
      "dpl_server-cpu-value-only",
    ]);
    expect(result.unreadable).toBe(0);
    expect(api.seen().map((s) => s.url)).toEqual([
      listUrl(FIRST_UNTIL),
      listUrl(1584722246178),
      listUrl(1584722236178),
    ]);
    expect(sleeps).toEqual([100, 100]);
  });

  test("counts overlapping pages once per uid", async () => {
    const first = fixtureBody("list/page-1");
    api.use(serve({ [FIRST_UNTIL]: first, 1584722246178: first }));
    expect((await list()).deployments.map((d) => d.uid)).toEqual([
      "dpl_elastic-12-cores",
      "dpl_refreshed-4-cores",
    ]);
  });

  test("rejects a full page without pagination", async () => {
    const deployments = Array.from({ length: 100 }, (_, i) =>
      fixtureDeployment(`dpl_${i}`, UNTIL - i),
    );
    api.use(serve({ [FIRST_UNTIL]: { deployments } }));
    await expect(list()).rejects.toBeInstanceOf(DeploymentListError);
  });

  test("a short page without pagination ends the list like a null next", async () => {
    api.use(serve({ [FIRST_UNTIL]: { deployments: [] } }));
    expect(await list()).toEqual({ deployments: [], unreadable: 0 });
    expect(api.seen()).toHaveLength(1);
  });

  test("an empty window", async () => {
    api.use(serve({ [FIRST_UNTIL]: fixtureBody("list/empty") }));
    expect(await list()).toEqual({ deployments: [], unreadable: 0 });
  });
});

test("keeps both endpoints with exclusive API bounds", async () => {
  const edges = [fixtureDeployment("dpl_end", UNTIL), fixtureDeployment("dpl_start", SINCE)];
  api.use(
    http.get(`${API}/v7/deployments`, ({ request }) => {
      const params = new URL(request.url).searchParams;
      const deployments = edges.filter(
        (d) =>
          d.createdAt > Number(params.get("since")) && d.createdAt < Number(params.get("until")),
      );
      return HttpResponse.json({ deployments, pagination: { next: null } });
    }),
  );
  expect((await list()).deployments.map((d) => d.uid)).toEqual(["dpl_end", "dpl_start"]);
});

test("Deployment outside the window is not counted", async () => {
  api.use(serve({ [FIRST_UNTIL]: fixtureBody("list/before-window") }));
  const result = await list();
  expect(result.deployments.map((d) => d.uid)).toEqual(["dpl_partial-duration"]);
});

describe("guards against a server that ignores the window or the cursor", () => {
  const deployments = Array.from({ length: 100 }, (_, i) =>
    fixtureDeployment(`dpl_${i}`, UNTIL - i),
  );
  test.each([{}, { next: FIRST_UNTIL }, { next: FIRST_UNTIL + 1 }])(
    "rejects a full page with missing or non-advancing cursor %j",
    async (cursor) => {
      const pagination = { count: 100, prev: null, ...cursor };
      api.use(serve({ [FIRST_UNTIL]: { deployments, pagination } }));
      await expect(list()).rejects.toBeInstanceOf(DeploymentListError);
      expect(api.seen()).toHaveLength(1);
    },
  );

  test("accepts a full final page with null next", async () => {
    api.use(serve({ [FIRST_UNTIL]: { deployments, pagination: { next: null } } }));
    expect((await list()).deployments).toHaveLength(100);
  });

  test("stops when a page's oldest createdAt is already before the window start", async () => {
    api.use(
      serve({
        [FIRST_UNTIL]: {
          deployments: [
            { uid: "dpl_in", createdAt: SINCE + 1 },
            { uid: "dpl_old", createdAt: SINCE - 1 },
          ],
          pagination: { next: SINCE - 1 },
        },
      }),
    );
    expect((await list()).deployments.map((d) => d.uid)).toEqual(["dpl_in"]);
    expect(api.seen()).toHaveLength(1);
  });
});

describe("drift never crashes an item, but a bad page fails the run", () => {
  test("items without a readable uid or createdAt are counted as unreadable", async () => {
    const good = { uid: "dpl_ok", createdAt: SINCE + 1 };
    api.use(
      serve({
        [FIRST_UNTIL]: {
          deployments: [
            good,
            { createdAt: SINCE + 2 },
            { uid: "dpl_no-time" },
            { uid: 7, createdAt: SINCE + 3 },
            { uid: "dpl_text-time", createdAt: "yesterday" },
            null,
          ],
          pagination: { next: null },
        },
      }),
    );
    expect(await list()).toEqual({ deployments: [good], unreadable: 5 });
  });

  test("a uid outside [A-Za-z0-9_-] is unreadable, so it never reaches a request path", async () => {
    const good = { uid: "dpl_Ok-1", createdAt: SINCE + 1 };
    const bad = ["..", ".", "a/b", "a?b", "a b", ""].map((uid) => ({ uid, createdAt: SINCE + 2 }));
    api.use(serve({ [FIRST_UNTIL]: { deployments: [good, ...bad], pagination: { next: null } } }));
    expect(await list()).toEqual({ deployments: [good], unreadable: 6 });
  });

  test.each([
    ["deployments is missing", { pagination: { next: null } }],
    ["deployments is not an array", { deployments: {} }],
    ["the body is not an object", []],
    ["pagination.next is a string", { deployments: [], pagination: { next: "x" } }],
  ])("%s", async (_name, body) => {
    api.use(serve({ [FIRST_UNTIL]: body }));
    await expect(list()).rejects.toBeInstanceOf(DeploymentListError);
  });
});

describe("attribution fields of a list item", () => {
  test("the attribution fixture keeps the registered fields of each item", async () => {
    api.use(serve({ [FIRST_UNTIL]: fixtureBody("list/attribution") }));
    const { deployments, unreadable } = await list();
    expect(unreadable).toBe(0);
    expect(deployments).toHaveLength(4);
    expect(deployments[0]).toMatchObject({
      uid: "dpl_git-github-production",
      name: "acme-web",
      projectId: "prj_acme_web",
      target: "production",
      source: "git",
      creator: { type: "user", username: "acme", githubLogin: "acme-dev" },
      attribution: { gitUser: { login: "acme-dev", type: "User" } },
      gitSource: { type: "github", ref: "main" },
    });
    expect(deployments[1]).toMatchObject({
      target: null,
      gitSource: { type: "cursor-origin", ref: "cursor/fix-header-1a2b" },
    });
    expect(deployments[2]).toMatchObject({ source: "v0-web", creator: { type: "app" } });
    expect(deployments[2]?.gitSource).toBeUndefined();
    expect(deployments[3]).toMatchObject({ source: "cli", target: "staging" });
  });

  test("wrong-typed fields become unavailable and the item is still counted", async () => {
    api.use(
      serve({
        [FIRST_UNTIL]: {
          deployments: [
            {
              uid: "dpl_drift",
              createdAt: SINCE + 1,
              name: 7,
              projectId: null,
              target: 5,
              source: {},
              creator: "x",
              attribution: { gitUser: { login: null, type: "Bot" } },
              gitSource: { type: "github", ref: 3 },
            },
          ],
          pagination: { next: null },
        },
      }),
    );
    const { deployments, unreadable } = await list();
    expect(unreadable).toBe(0);
    expect(deployments).toEqual([
      {
        uid: "dpl_drift",
        target: expect.any(Symbol),
        createdAt: SINCE + 1,
        attribution: { gitUser: { type: "Bot" } },
        gitSource: { type: "github" },
      },
    ]);
  });

  test("meta, emails and other unregistered keys do not travel with the item", async () => {
    api.use(
      serve({
        [FIRST_UNTIL]: {
          deployments: [
            { uid: "dpl_meta", createdAt: SINCE + 1, meta: { githubCommitRef: "main" }, team: {} },
          ],
          pagination: { next: null },
        },
      }),
    );
    const [only] = (await list()).deployments;
    expect(Object.keys(only ?? {})).not.toContain("meta");
    expect(Object.keys(only ?? {})).not.toContain("team");
  });
});

test("fetchBuilds percent-encodes a uid in the detail path", async () => {
  api.use(http.get(`${API}/v13/deployments/*`, () => HttpResponse.json({})));
  const client = createClient({ token: "t", baseUrl: API, sleep: async () => {} });
  await fetchBuilds({ client, deployments: [{ uid: "a/b c?d", createdAt: 0 }] });
  expect(api.seen().map((s) => s.url)).toEqual([`${API}/v13/deployments/a%2Fb%20c%3Fd`]);
});

describe("Coverage: billing + unavailable + failed === total", () => {
  const names = readdirSync(new URL("./fixtures/inspect/", import.meta.url)).map((n) =>
    n.replace(/\.json$/, ""),
  );
  // 404 (fails at once) and 500 (fails after the retries) stand for a detail that cannot be read.
  const failed = (name: string) => name === "gone" || name === "boom";
  const hasBilling = (name: string) =>
    z
      .looseObject({ duration: z.looseObject({ cpuTimeForBilling: z.number() }) })
      .safeParse(failed(name) ? undefined : fixtureBody(`inspect/${name}`)).success;

  test("random mixes of inspect fixtures and failing details", async () => {
    api.use(
      http.get(`${API}/v13/deployments/dpl_gone`, () => new HttpResponse(null, { status: 404 })),
      http.get(`${API}/v13/deployments/dpl_boom`, () => new HttpResponse(null, { status: 500 })),
      detailByUid,
    );
    const client = createClient({ token: "t", baseUrl: API, sleep: async () => {} });
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.constantFrom(...names, "gone", "boom"), { maxLength: 12 }),
        async (mix) => {
          const builds = await fetchBuilds({
            client,
            deployments: mix.map((n, i) => ({ uid: `dpl_${n}`, createdAt: i })),
          });
          const result = coverageOf(builds);
          expect(result).toEqual({
            total: mix.length,
            withBilling: mix.filter(hasBilling).length,
            unavailable: mix.filter((n) => !failed(n) && !hasBilling(n)).length,
            failed: mix.filter(failed).length,
          });
          expect(result.withBilling + result.unavailable + result.failed).toBe(result.total);
        },
      ),
      { numRuns: 25 },
    );
  });
});

test("unreadable targets are unavailable in terminal and JSON and protect previews", async () => {
  const project = { name: "web", gitSource: { ref: "main" } };
  api.use(
    serve({
      [FIRST_UNTIL]: {
        deployments: [
          { ...project, uid: "a", createdAt: SINCE + 1, target: 5 },
          { ...project, uid: "b", createdAt: SINCE + 2, target: null },
        ],
        pagination: { next: null },
      },
    }),
  );
  const { deployments } = await list();
  const builds = deployments.map((d) => ({ ...d, charge: chargeOf(1), ready: UNTIL }));
  const report = reportOf({
    version: "1.2.3",
    scope: undefined,
    window: { sinceMs: SINCE, untilMs: UNTIL },
    unreadable: 0,
    builds,
  });
  expect(report.fixes).toEqual([]);
  expect(report.superseded.count).toBe(0);
  expect(renderReport(report)).toMatch(/By target:\n {2}preview .*\n {2}unavailable /);
  expect(toJson(report).breakdowns.find((b) => b.name === "target")?.rows).toMatchObject([
    { kind: "key", key: "preview", builds: 1 },
    { kind: "unavailable", key: null, builds: 1 },
  ]);
});

test("stops without a pause or GET when the next exclusive until equals sinceMs", async () => {
  const sinceMs = 1584722246178;
  api.use(
    serve({ [FIRST_UNTIL]: fixtureBody("list/page-1"), [sinceMs]: fixtureBody("list/empty") }),
  );
  const sleeps: number[] = [];
  const result = await list(sleeps, sinceMs);
  expect(result.deployments.at(-1)?.createdAt).toBe(sinceMs);
  expect(api.seen()).toHaveLength(1);
  expect(sleeps).toEqual([]);
});
