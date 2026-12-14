import { expect, test } from "vitest";
import { resolveWindow } from "../src/model/window.ts";

test.each([
  ["2026-03-08", "2026-03-08T08:00Z", "2026-03-09T07:00Z"],
  ["2026-11-01", "2026-11-01T07:00Z", "2026-11-02T08:00Z"],
])("Pacific day %s includes both endpoints across daylight saving", (date, start, end) => {
  expect(resolveWindow({ since: date, until: date }, 0)).toEqual({
    sinceMs: Date.parse(start),
    untilMs: Date.parse(end) - 1,
  });
});

test("before Pacific midnight the default includes today through now and 29 prior dates", () => {
  const now = Date.parse("2026-11-03T07:59Z");
  expect(resolveWindow({ since: undefined, until: undefined }, now)).toEqual({
    sinceMs: Date.parse("2026-10-04T07:00Z"),
    untilMs: now,
  });
});
