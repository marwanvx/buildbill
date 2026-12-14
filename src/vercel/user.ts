import { z } from "zod";
import type { createClient } from "./client.ts";

// A wrong-typed or missing username becomes undefined ("unavailable"), never a crash or a guess.
const userResponse = z.looseObject({
  user: z
    .looseObject({ username: z.string().optional().catch(undefined) })
    .optional()
    .catch(undefined),
});

// Vercel CLI cli/src/util/get-user.ts: GET /v2/user without a teamId; whoami prints user.username.
export async function fetchUsername(
  client: ReturnType<typeof createClient>,
): Promise<string | undefined> {
  const parsed = userResponse.safeParse(await client.request("GET", "/v2/user"));
  return parsed.success ? parsed.data.user?.username : undefined;
}
