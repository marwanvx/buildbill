import { z } from "zod";
import type { Client } from "./client.ts";
import { str } from "./lenient.ts";

const userResponse = z.looseObject({
  user: z.looseObject({ username: str, defaultTeamId: str }).optional().catch(undefined),
});

// Vercel CLI cli/src/util/get-user.ts: GET /v2/user without a teamId or slug; whoami prints user.username, get-scope.ts
// reads the northstar default team from user.defaultTeamId.
export async function fetchUser(
  client: Client,
): Promise<{ username: string | undefined; defaultTeamId: string | undefined }> {
  const parsed = userResponse.safeParse(await client.request("GET", "/v2/user"));
  const user = parsed.success ? parsed.data.user : undefined;
  return { username: user?.username, defaultTeamId: user?.defaultTeamId || undefined };
}
