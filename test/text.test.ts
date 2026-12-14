import { expect, test } from "vitest";
import { cpuMs, microUsd } from "../src/model/money.ts";
import { formatCpuMinutes, formatDollars } from "../src/report/text.ts";

test.each([
  [720_000, "12.0"],
  [0, "0.0"],
  [2_999, "0.0"],
  [3_000, "0.1"],
  [6_000, "0.1"],
  [59_999, "1.0"],
  [60_000, "1.0"],
  [90_000_000, "1,500.0"],
])("%i CPU ms is %s CPU minutes", (ms, text) => {
  expect(formatCpuMinutes(cpuMs(ms))).toBe(text);
});

// 85,714 ms is exactly 5,000 micro-dollars (half a cent), 85,000 ms is 4,958.
test.each([
  [0, "$0.00"],
  [720_000, "$0.04"],
  [85_000, "$0.00"],
  [85_714, "$0.01"],
  [3_600_000, "$0.21"],
  [1_000_000_000_000, "$58,333.33"],
])("%i CPU ms is %s", (ms, text) => {
  expect(formatDollars(microUsd(cpuMs(ms)))).toBe(text);
});
