import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

test("0.1.0 has a dated changelog entry", () => {
  expect(readFileSync("CHANGELOG.md", "utf8")).toContain("## [0.1.0] - 2026-12-14");
});

test("the first publish uses a temporary token that is removed afterwards", () => {
  const guide = readFileSync("CONTRIBUTING.md", "utf8");
  expect(guide).toMatch(/gh secret set NPM_TOKEN.*Trusted Publisher.*gh secret delete NPM_TOKEN/s);
  expect(readFileSync(".github/workflows/release.yml", "utf8")).toContain(
    "NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}",
  );
});
