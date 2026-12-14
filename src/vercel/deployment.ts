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

// Keep list order and attribution even when a detail is unavailable after retries.
export async function fetchBuilds(opts: {
  client: Client;
  onProgress?: (completed: number) => void;
  deployments: readonly ListedDeployment[];
}): Promise<Build[]> {
  const { client, deployments } = opts;
  const builds: Build[] = [];
  let completed = 0;
  const queue = deployments.entries();
  let stopped = false;
  const worker = async () => {
    try {
      for (const [i, listed] of queue) {
        if (stopped) return;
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
        if (!stopped) opts.onProgress?.(++completed);
      }
    } catch (err) {
      stopped = true;
      throw err;
    }
  };
  await Promise.all(Array.from({ length: MAX_IN_FLIGHT }, worker));
  return builds;
}
