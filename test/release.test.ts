import { expect, test } from "vitest";
import { checkTag } from "../tools/release/check-tag.ts";

test("rejects a release tag that differs from the package version", () => {
  expect(() => checkTag({ tag: "v0.2.0", version: "0.1.0" })).toThrow(
    "Expected v0.1.0, got v0.2.0",
  );
});

test("accepts the exact release tag for the package version", () => {
  expect(() => checkTag({ tag: "v0.1.0", version: "0.1.0" })).not.toThrow();
});
