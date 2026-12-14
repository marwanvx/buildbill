import { z } from "zod";
import type { createClient } from "./client.ts";
import { str } from "./lenient.ts";

const userResponse = z.looseObject({
  user: z.looseObject({ username: str }).optional().catch(undefined),
});

// Vercel CLI cli/src/util/get-user.ts: GET /v2/user without a teamId; whoami prints user.username.
export async function fetchUsername(
  client: ReturnType<typeof createClient>,
): Promise<string | undefined> {
  const parsed = userResponse.safeParse(await client.request("GET", "/v2/user"));
  return parsed.success ? parsed.data.user?.username : undefined;
}
