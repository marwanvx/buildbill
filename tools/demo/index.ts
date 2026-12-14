import { setupServer } from "msw/node";
import pkg from "../../package.json" with { type: "json" };
import { main } from "../../src/cli/main.ts";
import { systemDeps } from "../../src/vercel/auth.ts";
import { API, detailByUid, listPage } from "../../test/fixture-api.ts";

const day = "2020-03-20";
const now = () => Date.parse(day);
const server = setupServer(listPage("list/attribution"), detailByUid);
server.listen({ onUnhandledFrame: "error" });
try {
  process.exitCode = await main(
    [
      "--api",
      API,
      "--team",
      "acme",
      "--since",
      day,
      "--until",
      day,
      "--card",
      "docs/demo-card.png",
    ],
    {
      version: pkg.version,
      color: false,
      stderrIsTTY: false,
      stdout: (text) => process.stdout.write(text),
      stderr: (text) => process.stderr.write(text),
      now,
      auth: { ...systemDeps(), env: { VERCEL_TOKEN: "demo" }, nowMs: now },
    },
  );
} finally {
  server.close();
}
