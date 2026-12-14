export type CpuMsResult =
  { readonly kind: "cpu-ms"; readonly cpuMs: number } | { readonly kind: "unavailable" };

const UNAVAILABLE: CpuMsResult = { kind: "unavailable" };

// Missing input is "unavailable", never inferred (Vercel CLI inspect: formatCpuMinutes / formatDuration).
export function cpuMs(input: {
  readonly timeForBillingMs: number | undefined;
  readonly cores: number | undefined;
}): CpuMsResult {
  const { timeForBillingMs, cores } = input;
  if (timeForBillingMs === undefined || cores === undefined) return UNAVAILABLE;
  if (!Number.isSafeInteger(timeForBillingMs) || !Number.isSafeInteger(cores)) return UNAVAILABLE;
  if (timeForBillingMs < 0 || cores < 0) return UNAVAILABLE;
  const product = timeForBillingMs * cores;
  return Number.isSafeInteger(product) ? { kind: "cpu-ms", cpuMs: product } : UNAVAILABLE;
}
