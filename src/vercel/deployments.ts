import { z } from "zod";
import type { createClient } from "./client.ts";
import { num, str } from "./lenient.ts";

// An item that is not an object, or lacks a readable uid or createdAt, is counted as unreadable, not fatal; a page that
// fails this schema fails the run (a partial list undercounts). Nested in one schema so `pnpm contract` sees the paths.
const page = z.looseObject({
  deployments: z.array(z.looseObject({ uid: str, createdAt: num }).catch({})),
  pagination: z.looseObject({ next: z.number().nullable().optional() }).optional(),
});

type ListedDeployment = { uid: string; createdAt: number };
export type DeploymentList = { deployments: ListedDeployment[]; unreadable: number };

export class DeploymentListError extends Error {
  constructor() {
    super("deployment list page has an unexpected shape");
    this.name = "DeploymentListError";
  }
}

// Port of Vercel CLI cli/src/util/client.ts Client.fetchPaginated (limit=100, until=pagination.next, 100 ms pause, stop at a
// falsy next), against /v7 because the pinned OpenAPI spec no longer documents the CLI's /v6. `since` and the first `until`
// bound the window server side; the createdAt filter is ours, as `since` is not in the CLI's tests.
// shortcut: a cursor that does not move is not detected (the CLI does not either); add a guard if Vercel ever does that.
export async function listDeployments(opts: {
  client: ReturnType<typeof createClient>;
  sinceMs: number;
  untilMs: number;
  sleep: (ms: number) => Promise<void>;
}): Promise<DeploymentList> {
  const { client, sinceMs, untilMs, sleep } = opts;
  const deployments: ListedDeployment[] = [];
  let unreadable = 0;
  let until = untilMs;
  for (;;) {
    const body = page.safeParse(
      await client.request("GET", `/v7/deployments?limit=100&since=${sinceMs}&until=${until}`),
    );
    if (!body.success) throw new DeploymentListError();
    for (const { uid, createdAt } of body.data.deployments) {
      if (uid === undefined || createdAt === undefined) unreadable++;
      else if (createdAt >= sinceMs && createdAt <= untilMs) deployments.push({ uid, createdAt });
    }
    const next = body.data.pagination?.next;
    if (!next) return { deployments, unreadable };
    await sleep(100);
    until = next;
  }
}
