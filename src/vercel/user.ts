import { z } from "zod";
import type { Client } from "./client.ts";
import { str } from "./lenient.ts";

const userResponse = z.looseObject({
  user: z.looseObject({ defaultTeamId: str }).optional().catch(undefined),
});

// Vercel CLI cli/src/util/get-user.ts fetches /v2/user without team scope for get-scope.ts.
export async function fetchUser(client: Client): Promise<{ defaultTeamId: string | undefined }> {
  const parsed = userResponse.safeParse(await client.request("GET", "/v2/user"));
  return { defaultTeamId: parsed.data?.user?.defaultTeamId || undefined };
}
