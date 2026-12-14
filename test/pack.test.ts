import { execSync } from "node:child_process";
import { expect, test } from "vitest";
import { z } from "zod";

test("the tarball includes LICENSE and only distributable files", () => {
  const output = execSync("pnpm pack --dry-run --json", { encoding: "utf8" });
  const pack = z.object({ files: z.array(z.object({ path: z.string() })) });
  const paths = pack.parse(JSON.parse(output)).files.map((file) => file.path);

  expect(paths).toContain("LICENSE");
  const allowed = ["README.md", "LICENSE", "package.json"];
  expect(paths.filter((path) => !path.startsWith("dist/") && !allowed.includes(path))).toEqual([]);
});
