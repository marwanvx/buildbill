import { z } from "zod";
import { type Build, chargeOf, readyStateSchema } from "../model/build.ts";
import { type Client, VercelApiError } from "./client.ts";
import type { ListedDeployment } from "./deployments.ts";
import { type Known, num, str } from "./lenient.ts";

const deployment = z.looseObject({
  readyState: readyStateSchema.optional().catch(undefined),
  ready: num,
  duration: z
    .looseObject({
      timeToReady: num,
      timeToContainerExit: num,
      timeForBilling: num,
      cpuTimeForBilling: num,
    })
    .optional()
    .catch(undefined),
  resourceConfig: z
    .looseObject({
      buildMachine: z
        .looseObject({ purchaseType: str, machineSelectionType: str, cores: num })
        .optional()
        .catch(undefined),
    })
    .optional()
    .catch(undefined),
});

type DeploymentBilling = Known<z.infer<typeof deployment>>;

export function parseDeploymentBilling(body: unknown): DeploymentBilling | undefined {
  const parsed = deployment.safeParse(body);
  return parsed.success ? parsed.data : undefined;
}

const MAX_IN_FLIGHT = 4;

// One GET /v13/deployments/{uid} per deployment (the detail has the billing fields, the list has none), four at a time, one
// Build each in input order. A deployment whose detail lacks a usable duration.cpuTimeForBilling, is unreadable or fails after
// the client's retries is "unavailable": counted, never dropped, never estimated, its list attribution kept. Authentication failures and
// bugs still fail the run.
export async function fetchBuilds(opts: {
  client: Client;
  onProgress?: (completed: number) => void;
  deployments: readonly ListedDeployment[];
}): Promise<Build[]> {
  const { client, deployments } = opts;
  const builds: Build[] = [];
  let completed = 0;
  const queue = deployments.entries();
  const worker = async () => {
    for (const [i, listed] of queue) {
      let detail: DeploymentBilling | undefined;
      try {
        detail = parseDeploymentBilling(
          await client.request("GET", `/v13/deployments/${encodeURIComponent(listed.uid)}`),
        );
      } catch (err) {
        if (!(err instanceof VercelApiError) || (err.kind === "http" && err.status === 401))
          throw err;
      }
      const machine = detail?.resourceConfig?.buildMachine;
      builds[i] = {
        ...listed,
        readyState: detail?.readyState,
        ready: detail?.ready,
        machine,
        charge: chargeOf(detail?.duration?.cpuTimeForBilling),
      };
      opts.onProgress?.(++completed);
    }
  };
  await Promise.all(Array.from({ length: MAX_IN_FLIGHT }, worker));
  return builds;
}
