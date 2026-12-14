import { z } from "zod";
import type { Client, TeamScope } from "./client.ts";
import { str } from "./lenient.ts";

const teamResponse = z.looseObject({ slug: str });

// Vercel CLI cli/src/util/teams/get-team-by-id-or-slug.ts, using the versioned route for IDs only.
export async function teamDisplayName(client: Client, team: TeamScope): Promise<string> {
  if ("slug" in team) return team.slug;
  try {
    const path = `/v2/teams/${encodeURIComponent(team.teamId)}`;
    const parsed = teamResponse.safeParse(await client.request("GET", path));
    const slug = parsed.data?.slug;
    return slug && !/[\s\p{Cc}]/u.test(slug) ? slug : team.teamId;
  } catch {
    return team.teamId;
  }
}
