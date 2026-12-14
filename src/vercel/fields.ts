// The only Vercel response fields the code may read; `pnpm contract` checks each against its pinned source (docs/ORACLE.md).
// `get` (OpenAPI sources only) is the GET path whose 200 response schema must contain the field.
export type Field = { path: string; source: string; get?: string };

const OPENAPI = "openapi:vercel-spec.json";
const INSPECT = "vercel-cli:cli/src/commands/inspect/index.ts";
const CLIENT = "vercel-cli:cli/src/util/client.ts";
const CRED_STORAGE = "vercel-cli:cli-config/src/cred-storage.ts";
const DEPLOYMENT = "/v13/deployments/{idOrUrl}";
const USER = "/v2/user";
const TEAM = "/v2/teams/{teamId}";
const LIST = "/v7/deployments";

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
  { path: "readyState", source: OPENAPI, get: DEPLOYMENT },
  { path: "ready", source: OPENAPI, get: DEPLOYMENT },
  { path: "user", source: OPENAPI, get: USER },
  { path: "user.username", source: OPENAPI, get: USER },
  { path: "user.defaultTeamId", source: OPENAPI, get: USER },
  { path: "slug", source: OPENAPI, get: TEAM },
  { path: "deployments", source: OPENAPI, get: LIST },
  { path: "deployments.uid", source: OPENAPI, get: LIST },
  { path: "deployments.createdAt", source: OPENAPI, get: LIST },
  { path: "deployments.name", source: OPENAPI, get: LIST },
  { path: "deployments.projectId", source: OPENAPI, get: LIST },
  { path: "deployments.target", source: OPENAPI, get: LIST },
  { path: "deployments.source", source: OPENAPI, get: LIST },
  { path: "deployments.creator", source: OPENAPI, get: LIST },
  { path: "deployments.creator.type", source: OPENAPI, get: LIST },
  { path: "deployments.creator.username", source: OPENAPI, get: LIST },
  { path: "deployments.creator.githubLogin", source: OPENAPI, get: LIST },
  { path: "deployments.attribution", source: OPENAPI, get: LIST },
  { path: "deployments.attribution.gitUser", source: OPENAPI, get: LIST },
  { path: "deployments.attribution.gitUser.login", source: OPENAPI, get: LIST },
  { path: "deployments.attribution.gitUser.type", source: OPENAPI, get: LIST },
  { path: "deployments.gitSource", source: OPENAPI, get: LIST },
  { path: "deployments.gitSource.type", source: OPENAPI, get: LIST },
  { path: "deployments.gitSource.ref", source: OPENAPI, get: LIST },
  { path: "pagination", source: OPENAPI, get: LIST },
  { path: "pagination.next", source: OPENAPI, get: LIST },
  // fields of the Vercel CLI's own auth.json and config.json (src/vercel/auth.ts), not API responses
  { path: "token", source: CLIENT },
  { path: "expiresAt", source: CLIENT },
  { path: "refreshToken", source: CRED_STORAGE },
  { path: "credStorage", source: CRED_STORAGE },
  // types.ts declares it as `currentTeam?:` (no dot read, which the check needs); client.ts reads `config.currentTeam`
  { path: "currentTeam", source: CLIENT },
];
