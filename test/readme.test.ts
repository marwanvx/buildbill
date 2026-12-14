import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { runDemo } from "../tools/demo/run.ts";

test("README.md shows the exact output of pnpm demo", async () => {
  const { code, stdout, stderr } = await runDemo();
  expect(code, stderr).toBe(0);

  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  const block = readme.match(/<!-- demo:start -->\n```text\n(.*?)```\n<!-- demo:end -->/s);
  expect(block?.[1], "Update the demo in README.md with the output of pnpm demo").toBe(stdout);
});

test("README links work outside the repository", () => {
  const readme = readFileSync("README.md", "utf8");
  expect(readme).not.toMatch(/\]\((?!https:\/\/|#)/);
});

test("README warns that both rules can skip open-PR previews", () => {
  const readme = readFileSync("README.md", "utf8");
  expect(readme).toMatch(/`ignoreCommand`[^.]*`deploymentEnabled`[^.]*skip[^.]*PR is open/);
});
