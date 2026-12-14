import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { expect, test } from "vitest";
import pkg from "../package.json" with { type: "json" };

test("--version prints the package version", async () => {
  const { stdout } = await promisify(execFile)(process.execPath, ["src/cli/index.ts", "--version"]);
  expect(stdout.trim()).toBe(pkg.version);
});
