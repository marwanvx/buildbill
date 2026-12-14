import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

function requiredIds(form: "invoice-match" | "bug") {
  const yaml = readFileSync(`.github/ISSUE_TEMPLATE/${form}.yml`, "utf8");
  return yaml
    .split(/^ +- type: /m)
    .filter((field) => /^ +validations:\r?\n +required: true$/m.test(field))
    .map((field) => /^ +id: (\S+)$/m.exec(field)?.[1])
    .sort();
}

test("invoice comparisons require both amounts, the window, coverage and version", () => {
  expect(requiredIds("invoice-match")).toEqual([
    "coverage",
    "estimate",
    "invoice",
    "version",
    "window",
  ]);
});

test("bug reports require the environment, command, output and expected behavior", () => {
  expect(requiredIds("bug")).toEqual(["command", "expected", "node", "os", "output", "version"]);
});
