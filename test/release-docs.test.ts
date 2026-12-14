import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

test("0.1.0 has a dated changelog entry", () => {
  expect(readFileSync("CHANGELOG.md", "utf8")).toContain("## [0.1.0] - 2026-12-14");
});
