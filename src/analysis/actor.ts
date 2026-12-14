import type { Attribution } from "../model/build.ts";
import { attributeText } from "./attributes.ts";

export type ActorKind = "coding agent" | "bot" | "human" | "unknown";

type CodingAgentLogin = { readonly login: string; readonly source: string };

// Commit-author logins (what attribution.gitUser.login holds), each with a public page showing that agent's commits; researched 2026-12-14.
// Left out: coderabbitai[bot] (reviews only), vercel[bot] (generic), cursor[bot] (PR author, not commit author).
export const CODING_AGENT_LOGINS: readonly CodingAgentLogin[] = [
  {
    login: "Copilot",
    source: "https://github.com/abbhardwa/Relational-Database-Query-Parser/pull/2",
  },
  {
    login: "devin-ai-integration[bot]",
    source: "https://github.com/axiom-crypto/axiom-sdk-client/pull/82",
  },
  {
    login: "claude[bot]",
    source: "https://raw.githubusercontent.com/anthropics/claude-code-action/main/docs/faq.md",
  },
  { login: "cursoragent", source: "https://github.com/s624758043/github-slideshow/pull/11" },
  {
    login: "google-labs-jules[bot]",
    source: "https://github.com/sergey9519546/CREATEYOURTHUMBNAIL/pull/311",
  },
  { login: "lovable-dev[bot]", source: "https://docs.lovable.dev/integrations/github" },
  {
    login: "gpt-engineer-app[bot]",
    source: "https://github.com/jbyh/Reim/commit/9dc0fd1bd04e5ec0900c4faed8007a9f1264a2fc",
  },
  {
    login: "replit-agent",
    source: "https://github.com/jotaemegohurdett-star/Candys/pull/1",
  },
  { login: "v0", source: "https://github.com/nick800142-ship-it/1/pull/516" },
  {
    login: "amazon-q-developer[bot]",
    source: "https://github.com/YaropolkPolyakoff/LabWork01FileProcessing/pull/79",
  },
  {
    login: "chatgpt-codex-connector[bot]",
    source: "https://github.com/daisy976/test-repo/pull/1",
  },
  {
    login: "factory-droid[bot]",
    source: "https://github.com/digitalsapiensos/poc-pc0028-prism-plano/pull/4",
  },
  { login: "sweep-nightly[bot]", source: "https://github.com/wwzeng1/redis-py/pull/2" },
];

const AGENT_LOGINS = new Set(CODING_AGENT_LOGINS.map((a) => a.login.toLowerCase()));
const BOT_CREATOR_TYPES = new Set(["app", "integration", "system"]);

/** Spec order, first match wins (specs/cost-breakdown "Actor kind"); logins compare case-insensitively. */
export function actorKind(build: Attribution): ActorKind {
  const gitUser = build.attribution?.gitUser;
  const login = attributeText(gitUser?.login)?.toLowerCase();
  const creatorType = attributeText(build.creator?.type);

  if (
    build.gitSource?.type === "cursor-origin" ||
    build.source === "v0-web" ||
    (login !== undefined && AGENT_LOGINS.has(login))
  )
    return "coding agent";
  if (
    gitUser?.type === "Bot" ||
    login?.endsWith("[bot]") ||
    (creatorType !== undefined && BOT_CREATOR_TYPES.has(creatorType))
  )
    return "bot";
  if ((gitUser !== undefined && gitUser !== null) || creatorType === "user") return "human";
  return "unknown";
}
