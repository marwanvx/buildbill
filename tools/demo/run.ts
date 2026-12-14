import { setupServer } from "msw/node";
import pkg from "../../package.json" with { type: "json" };
import { main } from "../../src/cli/main.ts";
import { systemDeps } from "../../src/vercel/auth.ts";
import { API, detailByUid, listPage } from "../../test/fixture-api.ts";

const day = "2020-03-20";
const now = () => Date.parse(day);

export async function runDemo(cardPath?: string) {
  const args = ["--api", API, "--team", "acme", "--since", day, "--until", day];
  if (cardPath !== undefined) args.push("--card", cardPath);

  let stdout = "";
  let stderr = "";
  const server = setupServer(listPage("list/attribution"), detailByUid);
  server.listen({ onUnhandledFrame: "error" });
  try {
    const code = await main(args, {
      version: pkg.version,
      color: false,
      stderrIsTTY: false,
      stdout: (text) => {
        stdout += text;
      },
      stderr: (text) => {
        stderr += text;
      },
      now,
      auth: { ...systemDeps(), env: { VERCEL_TOKEN: "demo" }, nowMs: now },
    });
    return { code, stdout, stderr };
  } finally {
    server.close();
  }
}
