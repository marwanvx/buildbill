import { type CpuMs, type MicroUsd, MS_PER_MINUTE } from "../model/money.ts";
import { type BillingWindow, pacificDay } from "../model/window.ts";
import type { Report } from "./report.ts";
export const disclaimer =
  "Estimate from billed CPU time; not yet checked against a Vercel invoice.";

export const formatWindow = ({ sinceMs, untilMs }: BillingWindow) =>
  `${pacificDay(sinceMs)} to ${pacificDay(untilMs)} (Pacific Time)`;

export const formatCoverage = ({ withBilling, total }: Report["coverage"]) =>
  `${formatInteger(withBilling)} of ${formatBuilds(total)} had billing data`;

export const count = (n: number, one: string, many: string) =>
  `${formatInteger(n)} ${n === 1 ? one : many}`;

export const formatBuilds = (n: number) => count(n, "build", "builds");

const number = new Intl.NumberFormat("en-US");

export const formatInteger = (n: number): string => number.format(n);

/** Integer `n / divisor`, rounded half up, without leaving the safe integers. */
function roundedQuotient(n: number, divisor: number): number {
  return Math.floor(n / divisor) + (n % divisor >= divisor / 2 ? 1 : 0);
}

/** CPU minutes with one decimal, half up to 0.1 minute: 720,000 ms is "12.0". */
export function formatCpuMinutes(ms: CpuMs): string {
  const tenths = roundedQuotient(ms, MS_PER_MINUTE / 10);
  return `${number.format(Math.floor(tenths / 10))}.${tenths % 10}`;
}

/** Dollars with cents, half up to the cent: 42,000 micro-dollars is "$0.04". */
export function formatDollars(money: MicroUsd): string {
  const cents = roundedQuotient(money, 10_000);
  return `$${number.format(Math.floor(cents / 100))}.${String(cents % 100).padStart(2, "0")}`;
}

export function formatCost({ cpuMs, microUsd }: { cpuMs: CpuMs; microUsd: MicroUsd }): string {
  return `${formatCpuMinutes(cpuMs)} CPU minutes, ${formatDollars(microUsd)}`;
}
