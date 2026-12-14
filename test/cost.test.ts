import fc from "fast-check";
import { expect, test } from "vitest";
import { cpuMs, microUsd, PRICE_MICRO_USD_PER_CPU_MINUTE, sumCpuMs } from "../src/model/money.ts";
import { formatCpuMinutes } from "../src/report/text.ts";

// Largest input whose product with the price stays a safe integer.
const MAX_PRICEABLE = Math.floor(
  (Number.MAX_SAFE_INTEGER - 30_000) / PRICE_MICRO_USD_PER_CPU_MINUTE,
);
const priceable = fc.integer({ min: 0, max: MAX_PRICEABLE });

test("golden: 720,000 ms is 12 CPU minutes and 42,000 micro-dollars", () => {
  expect(formatCpuMinutes(cpuMs(720_000))).toBe("12.0");
  expect(microUsd(cpuMs(720_000))).toBe(42_000);
});

test("golden: one minute costs the price constant", () => {
  expect(microUsd(cpuMs(60_000))).toBe(3_500);
});

test("rounding is half up at the micro-dollar boundary", () => {
  expect(microUsd(cpuMs(0))).toBe(0);
  expect(microUsd(cpuMs(1))).toBe(0);
  expect(microUsd(cpuMs(8))).toBe(0); // 28,000 / 60,000
  expect(microUsd(cpuMs(9))).toBe(1); // 31,500 / 60,000
});

test("constructors reject fractions, negatives, NaN and unsafe integers", () => {
  for (const bad of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53]) {
    expect(() => cpuMs(bad)).toThrow(RangeError);
  }
});

test("pricing refuses a product that is not a safe integer", () => {
  expect(() => microUsd(cpuMs(MAX_PRICEABLE + 1))).toThrow(RangeError);
});

test("sumCpuMs adds and refuses an unsafe total", () => {
  expect(sumCpuMs([cpuMs(720_000), cpuMs(60_000)])).toBe(780_000);
  expect(sumCpuMs([])).toBe(0);
  expect(() => sumCpuMs([cpuMs(Number.MAX_SAFE_INTEGER), cpuMs(1)])).toThrow(RangeError);
});

test("property: money is a non-negative integer", () => {
  fc.assert(
    fc.property(priceable, (n) => {
      const m = microUsd(cpuMs(n));
      expect(Number.isSafeInteger(m)).toBe(true);
      expect(m).toBeGreaterThanOrEqual(0);
    }),
  );
});

test("property: money never decreases as CPU time grows", () => {
  fc.assert(
    fc.property(priceable, priceable, (a, b) => {
      const [lo, hi] = a <= b ? [a, b] : [b, a];
      expect(microUsd(cpuMs(lo))).toBeLessThanOrEqual(microUsd(cpuMs(hi)));
    }),
  );
});

test("property: equals exact half-up rounding computed with BigInt", () => {
  fc.assert(
    fc.property(priceable, (n) => {
      const exact = (BigInt(n) * 3_500n + 30_000n) / 60_000n;
      expect(BigInt(microUsd(cpuMs(n)))).toBe(exact);
    }),
  );
});
