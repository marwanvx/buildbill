import { describe, expect, test } from "vitest";
import { actorKind, CODING_AGENT_LOGINS } from "../src/analysis/actor.ts";

const gitUser = (login: string, type?: string) => ({ attribution: { gitUser: { login, type } } });

describe("actor kind", () => {
  test("Dependabot is a bot", () => {
    expect(actorKind(gitUser("dependabot[bot]"))).toBe("bot");
  });

  test("Cursor agent: gitSource.type cursor-origin is a coding agent", () => {
    expect(actorKind({ gitSource: { type: "cursor-origin" } })).toBe("coding agent");
  });

  test("No attribution is unknown", () => {
    expect(actorKind({})).toBe("unknown");
    expect(actorKind({ creator: {} })).toBe("unknown");
  });

  test("coding agent: source v0-web", () => {
    expect(actorKind({ source: "v0-web" })).toBe("coding agent");
  });

  test("coding agent: listed login, compared case-insensitively", () => {
    expect(actorKind(gitUser("claude[bot]"))).toBe("coding agent");
    expect(actorKind(gitUser("CLAUDE[BOT]"))).toBe("coding agent");
    expect(actorKind(gitUser("copilot"))).toBe("coding agent");
  });

  test("bot: gitUser type Bot, [bot] suffix, creator type app, integration, system", () => {
    expect(actorKind(gitUser("renovate", "Bot"))).toBe("bot");
    expect(actorKind(gitUser("Renovate[BOT]"))).toBe("bot");
    for (const type of ["app", "integration", "system"]) {
      expect(actorKind({ creator: { type } })).toBe("bot");
    }
  });

  test("human: any other gitUser, or creator type user", () => {
    expect(actorKind(gitUser("octocat", "User"))).toBe("human");
    expect(actorKind({ attribution: { gitUser: {} } })).toBe("human");
    expect(actorKind({ creator: { type: "user" } })).toBe("human");
  });

  test("unknown: an unrecognised creator type", () => {
    expect(actorKind({ creator: { type: "alien" } })).toBe("unknown");
  });

  test("first match wins: agent beats bot, bot beats human", () => {
    expect(actorKind({ gitSource: { type: "cursor-origin" }, ...gitUser("x", "Bot") })).toBe(
      "coding agent",
    );
    expect(actorKind({ source: "v0-web", creator: { type: "app" } })).toBe("coding agent");
    expect(actorKind({ creator: { type: "app" }, ...gitUser("octocat") })).toBe("bot");
    expect(actorKind({ creator: { type: "user" }, ...gitUser("x[bot]") })).toBe("bot");
  });
});

describe("coding-agent list", () => {
  test("Sourced logins: every entry has a login and an https source URL", () => {
    expect(CODING_AGENT_LOGINS.length).toBeGreaterThan(0);
    for (const { login, source } of CODING_AGENT_LOGINS) {
      expect(login).not.toBe("");
      expect(new URL(source).protocol).toBe("https:");
    }
  });

  test("logins are unique ignoring case", () => {
    const logins = CODING_AGENT_LOGINS.map((a) => a.login.toLowerCase());
    expect(new Set(logins).size).toBe(logins.length);
  });
});
