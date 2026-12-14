import { z } from "zod";
import { type Attribution, type Build, targetSchema } from "../model/build.ts";
import type { BillingWindow } from "../model/window.ts";
import type { Client } from "./client.ts";
import { num, str } from "./lenient.ts";

// An item that is not an object, or lacks a readable uid or createdAt, or has a uid outside UID, is counted as unreadable, not fatal; a page that
// fails this schema fails the run (a partial list undercounts). A wrong-typed attribution field is unavailable: the item
// is still counted. Nested in one schema so `pnpm contract` sees the paths.
const page = z.looseObject({
  deployments: z.array(
    z
      .looseObject({
        uid: str,
        createdAt: num,
        name: str,
        projectId: str,
        target: targetSchema.optional(),
        source: str,
        creator: z
          .looseObject({ type: str, username: str, githubLogin: str })
          .optional()
          .catch(undefined),
        attribution: z
          .looseObject({
            gitUser: z.looseObject({ login: str, type: str }).optional().catch(undefined),
          })
          .optional()
          .catch(undefined),
        gitSource: z.looseObject({ type: str, ref: str }).optional().catch(undefined),
      })
      .catch({}),
  ),
  pagination: z.looseObject({ next: z.number().nullable().optional() }).optional(),
});

// A uid ends up in a request path: "..", "a/b" or "a?b" must not be able to reach another endpoint.
const UID = /^[A-Za-z0-9_-]+$/;
const PAGE_SIZE = 100;

export type ListedDeployment = Pick<Build, "uid" | "createdAt"> & Attribution;
type DeploymentList = { deployments: ListedDeployment[]; unreadable: number };

export class DeploymentListError extends Error {
  constructor() {
    super("deployment list page has an unexpected shape");
    this.name = "DeploymentListError";
  }
}

// Port of Vercel CLI cli/src/util/client.ts Client.fetchPaginated (limit=100, until=pagination.next, 100 ms pause, stop at a
// falsy next), against /v7 because the pinned OpenAPI spec no longer documents the CLI's /v6. `since` and the first `until`
// bound the window server side; the createdAt filter is ours, as `since` is not in the CLI's tests. Two guards the CLI lacks
// keep a misbehaving server from walking the whole history: a cursor that did not move, and a page already older than the window.
export async function listDeployments(
  opts: BillingWindow & {
    client: Client;
    sleep: (ms: number) => Promise<void>;
    onProgress?: (listed: number) => void;
  },
): Promise<DeploymentList> {
  const { client, sinceMs, untilMs, sleep } = opts;
  const deployments: ListedDeployment[] = [];
  const seen = new Set<string>();
  let unreadable = 0;
  // GET /v7/deployments uses "created after" and "created before" for our inclusive window.
  const since = sinceMs - 1;
  let until = untilMs + 1;
  for (;;) {
    const body = page.safeParse(
      await client.request(
        "GET",
        `/v7/deployments?limit=${PAGE_SIZE}&since=${since}&until=${until}`,
      ),
    );
    if (!body.success) throw new DeploymentListError();
    const next = body.data.pagination?.next;
    if (
      body.data.deployments.length >= PAGE_SIZE &&
      (next === undefined || (next !== null && next >= until))
    )
      throw new DeploymentListError();
    let oldest = Number.POSITIVE_INFINITY;
    for (const item of body.data.deployments) {
      const { uid, createdAt, name, projectId, target, source, creator, attribution, gitSource } =
        item;
      if (uid === undefined || createdAt === undefined || !UID.test(uid)) unreadable++;
      else {
        oldest = Math.min(oldest, createdAt);
        // Listed fields are picked by name, so `meta` and other unregistered keys never travel with a build.
        if (createdAt >= sinceMs && createdAt <= untilMs && !seen.has(uid)) {
          seen.add(uid);
          deployments.push({
            uid,
            createdAt,
            name,
            projectId,
            target,
            source,
            creator,
            attribution,
            gitSource,
          });
        }
      }
    }
    opts.onProgress?.(deployments.length);
    if (!next || next <= sinceMs || next >= until || oldest < sinceMs)
      return { deployments, unreadable };
    await sleep(100);
    until = next;
  }
}
