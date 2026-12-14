declare const cpuMsBrand: unique symbol;
declare const microUsdBrand: unique symbol;

/** Billed build CPU time in whole milliseconds. */
export type CpuMs = number & { readonly [cpuMsBrand]: true };
/** Money in whole micro-dollars (1 USD = 1,000,000). */
export type MicroUsd = number & { readonly [microUsdBrand]: true };

export const PRICE_SOURCE = "https://vercel.com/docs/pricing";
// "For paid teams, build usage starts at $0.0035 per CPU minute.", checked 2026-12-14.
export const PRICE_MICRO_USD_PER_CPU_MINUTE = 3_500;

export const MS_PER_MINUTE = 60_000;

function isNonNegativeSafeInteger(n: number): boolean {
  return Number.isSafeInteger(n) && n >= 0;
}

export function isCpuMs(n: number): n is CpuMs {
  return isNonNegativeSafeInteger(n);
}

function isMicroUsd(n: number): n is MicroUsd {
  return isNonNegativeSafeInteger(n);
}

export function cpuMs(n: number): CpuMs {
  if (!isCpuMs(n))
    throw new RangeError(`CPU milliseconds must be a non-negative safe integer, got ${n}`);
  return n;
}

export function sumCpuMs(values: readonly CpuMs[]): CpuMs {
  return cpuMs(values.reduce((a, b) => a + b, 0));
}

/** Price of the CPU time in micro-dollars, rounded half up. */
export function microUsd(ms: CpuMs): MicroUsd {
  const scaled = ms * PRICE_MICRO_USD_PER_CPU_MINUTE + MS_PER_MINUTE / 2;
  if (!Number.isSafeInteger(scaled))
    throw new RangeError(`CPU milliseconds too large to price exactly: ${ms}`);
  // remainder form keeps the division exact for every safe integer
  const result = (scaled - (scaled % MS_PER_MINUTE)) / MS_PER_MINUTE;
  if (!isMicroUsd(result)) throw new RangeError(`price is not a micro-dollar integer: ${result}`);
  return result;
}
