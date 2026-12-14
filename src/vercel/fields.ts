// The only Vercel response fields the code may read; `pnpm contract` checks each against its pinned source (docs/ORACLE.md).
// `get` (OpenAPI sources only) is the GET path whose 200 response schema must contain the field.
export type Field = { path: string; source: string; get?: string };

const OPENAPI = "openapi:vercel-spec.json";
const INSPECT = "vercel-cli:cli/src/commands/inspect/index.ts";
const CLIENT = "vercel-cli:cli/src/util/client.ts";
const CRED_STORAGE = "vercel-cli:cli-config/src/cred-storage.ts";
const DEPLOYMENT = "/v13/deployments/{idOrUrl}";
const USER = "/v2/user";

/** @public read by tools/contract through a dynamic import, which knip cannot follow */
export const FIELDS: readonly Field[] = [
  { path: "duration", source: OPENAPI, get: DEPLOYMENT },
  { path: "duration.timeToReady", source: OPENAPI, get: DEPLOYMENT },
  { path: "duration.timeToContainerExit", source: OPENAPI, get: DEPLOYMENT },
  { path: "duration.timeForBilling", source: OPENAPI, get: DEPLOYMENT },
  // the OpenAPI spec lacks it; the Vercel CLI inspect command is its only public definition
  { path: "duration.cpuTimeForBilling", source: INSPECT },
  { path: "resourceConfig", source: OPENAPI, get: DEPLOYMENT },
  { path: "resourceConfig.buildMachine", source: OPENAPI, get: DEPLOYMENT },
  { path: "resourceConfig.buildMachine.purchaseType", source: OPENAPI, get: DEPLOYMENT },
  { path: "resourceConfig.buildMachine.machineSelectionType", source: OPENAPI, get: DEPLOYMENT },
  { path: "resourceConfig.buildMachine.cores", source: OPENAPI, get: DEPLOYMENT },
  { path: "user", source: OPENAPI, get: USER },
  { path: "user.username", source: OPENAPI, get: USER },
  // fields of the Vercel CLI's own auth.json and config.json (src/vercel/auth.ts), not API responses
  { path: "token", source: CLIENT },
  { path: "expiresAt", source: CLIENT },
  { path: "refreshToken", source: CRED_STORAGE },
  { path: "credStorage", source: CRED_STORAGE },
];
