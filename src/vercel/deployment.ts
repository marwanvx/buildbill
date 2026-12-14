import { z } from "zod";

// A wrong-typed or null field becomes undefined ("unavailable"), never a crash or a guess.
const num = z.number().optional().catch(undefined);
const str = z.string().optional().catch(undefined);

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
