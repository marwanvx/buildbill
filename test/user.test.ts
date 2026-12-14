import { expect, test } from "vitest";
import { createClient } from "../src/vercel/client.ts";
import { fetchUser } from "../src/vercel/user.ts";
import { API, useMockApi, whoamiOk } from "./harness.ts";

const api = useMockApi();

test("user lookup returns only the default team", async () => {
  api.use(whoamiOk);
  const client = createClient({ token: "t", baseUrl: API });
  expect(await fetchUser(client)).toStrictEqual({ defaultTeamId: undefined });
});
