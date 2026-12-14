import { expect, test } from "vitest";
import { parseDeploymentBilling } from "../src/vercel/deployment.ts";

test("drift: wrong types become unavailable, unknown keys are kept at runtime", () => {
  const d = parseDeploymentBilling({
    duration: { timeToReady: 1000, cpuTimeForBilling: null },
    resourceConfig: "x",
    extra: true,
  });
  expect(d?.duration?.timeToReady).toBe(1000);
  expect(d?.duration?.cpuTimeForBilling).toBeUndefined();
  expect(d?.resourceConfig).toBeUndefined();
  expect(d).toHaveProperty("extra", true);
});

test("an unregistered field is a type error", () => {
  const d = parseDeploymentBilling({});
  // @ts-expect-error "extra" is not a registered field
  expect(d?.extra).toBeUndefined();
});
