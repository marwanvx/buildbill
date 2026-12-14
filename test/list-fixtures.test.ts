import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { z } from "zod";

const dir = new URL("./fixtures/list/", import.meta.url);
const inspectDir = new URL("./fixtures/inspect/", import.meta.url);

// Required fields of the GET /v7/deployments 200 body that buildbill reads, typed as the OpenAPI schema types them.
const listBody = z.looseObject({
  deployments: z.array(z.looseObject({ uid: z.string(), createdAt: z.number() })),
  pagination: z.looseObject({
    count: z.number(),
    next: z.number().nullable(),
    prev: z.number().nullable(),
  }),
});
const fixtureFile = z.looseObject({ source: z.string(), body: z.json() });

function load(name: string) {
  const raw: unknown = JSON.parse(readFileSync(new URL(`${name}.json`, dir), "utf8"));
  return fixtureFile.parse(raw);
}

const names = readdirSync(dir).map((f) => f.replace(/\.json$/, ""));
const inspectNames = new Set(readdirSync(inspectDir).map((f) => f.replace(/\.json$/, "")));
const pages = ["page-1", "page-2", "page-3"].map((n) => listBody.parse(load(n).body));

test("every list fixture is covered by a scenario", () => {
  expect(names.sort()).toEqual([
    "attribution",
    "before-window",
    "empty",
    "page-1",
    "page-2",
    "page-3",
  ]);
});

describe.each(names)("list fixture %s", (name) => {
  const { source, body } = load(name);

  test("names the OpenAPI endpoint and both CLI list sources", () => {
    expect(source.startsWith("openapi:vercel-spec.json#GET /v7/deployments")).toBe(true);
    expect(source).toContain("vercel-cli:cli/test/unit/commands/list/index.test.ts");
    expect(source).toContain("vercel-cli:cli/test/mocks/deployment.ts");
  });

  test("parses as the /v7 schema's required fields", () => {
    const parsed = listBody.parse(body);
    expect(parsed.pagination.count).toBe(parsed.deployments.length);
  });

  test("each uid names an inspect fixture that serves its detail", () => {
    for (const { uid } of listBody.parse(body).deployments) {
      expect(inspectNames).toContain(uid.replace(/^dpl_/, ""));
    }
  });
});

test("the schema rejects a deployment without uid or a createdAt typed as a string", () => {
  const page = {
    deployments: [{ uid: "dpl_x", createdAt: 1 }],
    pagination: { count: 1, next: null, prev: null },
  };
  expect(listBody.safeParse(page).success).toBe(true);
  expect(listBody.safeParse({ ...page, deployments: [{ createdAt: 1 }] }).success).toBe(false);
  expect(
    listBody.safeParse({ ...page, deployments: [{ uid: "dpl_x", createdAt: "1" }] }).success,
  ).toBe(false);
  expect(listBody.safeParse({ deployments: [] }).success).toBe(false);
});

test("three pages chain by pagination.next and the last next is null", () => {
  const [first, second, third] = pages;
  expect(first?.pagination.next).toBe(first?.deployments.at(-1)?.createdAt);
  expect(second?.pagination.next).toBe(second?.deployments.at(-1)?.createdAt);
  expect(third?.pagination.next).toBeNull();
  const uids = pages.flatMap((p) => p.deployments.map((x) => x.uid));
  expect(new Set(uids).size).toBe(uids.length);
});

test("before-window holds one deployment created before the other (2020-03-01 splits them)", () => {
  const times = listBody.parse(load("before-window").body).deployments.map((x) => x.createdAt);
  const since = Date.UTC(2020, 2, 1);
  expect(times.filter((t) => t < since)).toHaveLength(1);
  expect(times.filter((t) => t >= since)).toHaveLength(1);
});

test("empty page has no deployments and a null next", () => {
  const parsed = listBody.parse(load("empty").body);
  expect(parsed.deployments).toEqual([]);
  expect(parsed.pagination.next).toBeNull();
});
