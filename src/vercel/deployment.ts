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
  onRateLimit?: () => void;
  onProgress?: (completed: number) => void;
  deployments: readonly ListedDeployment[];
}): Promise<Build[]> {
  const { client, deployments } = opts;
  const builds: Build[] = [];
  let completed = 0;
  const queue = deployments.entries();
  const controller = new AbortController();
  const { signal } = controller;
  let consecutive429s = 0;
  let rateLimited = false;
  const worker = async () => {
    try {
      for (const [i, listed] of queue) {
        if (signal.aborted) return;
        let detail: DeploymentBilling | undefined;
        if (!rateLimited) {
          try {
            detail = parseDeploymentBilling(
              await client.request(
                "GET",
                `/v13/deployments/${encodeURIComponent(listed.uid)}`,
                signal,
              ),
            );
            consecutive429s = 0;
          } catch (err) {
            if (!(err instanceof VercelApiError) || (err.kind === "http" && err.status === 401))
              throw err;
            consecutive429s = err.finalStatus === 429 ? consecutive429s + 1 : 0;
            if (consecutive429s >= 3) rateLimited = true;
          }
        }
        const machine = detail?.resourceConfig?.buildMachine;
        builds[i] = {
          ...listed,
          readyState: detail?.readyState,
          ready: detail?.ready,
          machine,
          charge:
            detail === undefined
              ? { kind: "failed" }
              : chargeOf(detail.duration?.cpuTimeForBilling),
        };
        if (!signal.aborted && !rateLimited) opts.onProgress?.(++completed);
      }
    } catch (err) {
      if (signal.aborted) return;
      controller.abort();
      throw err;
    }
  };
  await Promise.all(Array.from({ length: MAX_IN_FLIGHT }, worker));
  if (rateLimited) opts.onRateLimit?.();
  return builds;
}
