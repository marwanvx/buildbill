import pkg from "../../package.json" with { type: "json" };
import { main } from "../../src/cli/main.ts";
import { systemDeps } from "../../src/vercel/auth.ts";

export async function runDemo(cardPath?: string) {
  const args = ["--demo"];
  if (cardPath !== undefined) args.push("--card", cardPath);

  let stdout = "";
  let stderr = "";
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
    auth: systemDeps(),
  });
  return { code, stdout, stderr };
}
