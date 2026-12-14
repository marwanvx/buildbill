import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

test("0.1.0 has a dated changelog entry", () => {
  expect(readFileSync("CHANGELOG.md", "utf8")).toContain("## [0.1.0] - 2026-12-14");
});

test("bootstrap sets the version before building and checks the executable before publishing", () => {
  const guide = readFileSync("CONTRIBUTING.md", "utf8");
  expect(guide).toMatch(
    /pnpm install --frozen-lockfile\s+npm version 0\.0\.0-bootstrap\.0 --no-git-tag-version\s+pnpm build\s+npm pack --dry-run.*dist\/index\.mjs.*npm login.*npm publish --access public --tag bootstrap/s,
  );
});
