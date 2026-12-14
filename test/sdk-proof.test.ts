import { readFileSync } from "node:fs";
import { Vercel } from "@vercel/sdk";
import { HTTPClient } from "@vercel/sdk/lib/http.js";
import { describe, expect, test } from "vitest";
import { z } from "zod";

const wrapper = z
  .object({ body: z.looseObject({}) })
  .parse(
    JSON.parse(
      readFileSync(new URL("./fixtures/inspect/elastic-12-cores.json", import.meta.url), "utf8"),
    ),
  );

// The SDK's response union has three members; each needs its own required fields (pinned OpenAPI
// spec, GET /v13/deployments/{idOrUrl}, 200 oneOf). The fixture body lacks them, so the test adds them.
const minimalMember = { aliasAssigned: false, id: "dpl_x", readyState: "READY" };
const detailMember = {
  aliasAssigned: false,
  bootedAt: 0,
  build: { env: [] },
  buildSkipped: false,
  buildingAt: 0,
  createdAt: 0,
  createdIn: "iad1",
  creator: { uid: "u", username: "n" },
  env: [],
  id: "dpl_x",
  inspectorUrl: "",
  isInConcurrentBuildsQueue: false,
  isInSystemBuildsQueue: false,
  meta: {},
  name: "n",
  ownerId: "o",
  plan: "pro",
  projectId: "p",
  projectSettings: {},
  public: false,
  readyState: "READY",
  regions: [],
  routes: null,
  status: "READY",
  type: "LAMBDAS",
  url: "u",
  version: 2,
};

// The real SDK call and its real response parsing; any other request fails the test.
async function parseWithSdk(required: object) {
  const body = JSON.stringify({ ...wrapper.body, ...required });
  const httpClient = new HTTPClient({
    fetcher: async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : input);
      const method = input instanceof Request ? input.method : init?.method;
      if (method !== "GET" || url.pathname !== "/v13/deployments/dpl_x") {
        throw new Error(`unexpected request ${method} ${url.href}`);
      }
      return new Response(body, { status: 200, headers: { "content-type": "application/json" } });
    },
  });
  const vercel = new Vercel({
    bearerToken: "test-token",
    serverURL: "http://sdk.invalid",
    httpClient,
  });
  return vercel.deployments.getDeployment({ idOrUrl: "dpl_x" });
}

describe("@vercel/sdk getDeployment on the elastic-12-cores fixture", () => {
  test("drops duration.cpuTimeForBilling, keeps timeForBilling (minimal union member)", async () => {
    const parsed = await parseWithSdk(minimalMember);
    expect(parsed).not.toHaveProperty("duration.cpuTimeForBilling");
    expect(parsed).toHaveProperty("duration.timeForBilling", 60_000);
    expect(parsed).not.toHaveProperty("resourceConfig");
  });

  test("drops duration.cpuTimeForBilling, keeps timeForBilling and buildMachine (detail member)", async () => {
    const parsed = await parseWithSdk(detailMember);
    expect(parsed).not.toHaveProperty("duration.cpuTimeForBilling");
    expect(parsed).toHaveProperty("duration.timeForBilling", 60_000);
    expect(parsed).toHaveProperty("resourceConfig.buildMachine", {
      machineSelectionType: "elastic",
      purchaseType: "enhanced",
      cores: 12,
    });
  });
});
