import { z } from "zod";
import { type Client, VercelApiError } from "./client.ts";
import { num, str } from "./lenient.ts";

const deployment = z.looseObject({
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

// Unknown keys survive parsing but are dropped from the type, so tsc rejects reads of unregistered fields.
type Known<T> = T extends object
  ? { [K in keyof T as string extends K ? never : number extends K ? never : K]: Known<T[K]> }
  : T;
export type DeploymentBilling = Known<z.infer<typeof deployment>>;

export function parseDeploymentBilling(body: unknown): DeploymentBilling | undefined {
  const parsed = deployment.safeParse(body);
  return parsed.success ? parsed.data : undefined;
}

const MAX_IN_FLIGHT = 4;

type Coverage = { total: number; withBilling: number; unavailable: number };

// One GET /v13/deployments/{uid} per deployment (the detail has the billing fields, the list has none), four at a time.
// A deployment whose detail lacks duration.cpuTimeForBilling, is unreadable or fails after the client's retries is
// "unavailable": counted, never dropped, never estimated. Only API errors are swallowed; a bug still fails the run.
export async function fetchCoverage(opts: {
  client: Client;
  deployments: readonly { uid: string }[];
}): Promise<Coverage> {
  const { client, deployments } = opts;
  let withBilling = 0;
  let unavailable = 0;
  const queue = deployments.values();
  const worker = async () => {
    for (const { uid } of queue) {
      try {
        const body = await client.request("GET", `/v13/deployments/${encodeURIComponent(uid)}`);
        if (typeof parseDeploymentBilling(body)?.duration?.cpuTimeForBilling === "number")
          withBilling++;
        else unavailable++;
      } catch (err) {
        if (!(err instanceof VercelApiError)) throw err;
        unavailable++;
      }
    }
  };
  await Promise.all(Array.from({ length: MAX_IN_FLIGHT }, worker));
  if (withBilling + unavailable !== deployments.length) {
    throw new Error("coverage counts do not add up to the deployment count");
  }
  return { total: deployments.length, withBilling, unavailable };
}
