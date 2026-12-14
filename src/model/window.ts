import { z } from "zod";

const DAY_MS = 86_400_000;
export const RETENTION_DAYS = 30;

export type BillingWindow = { sinceMs: number; untilMs: number };

const isoDay = z.iso.date();

function parseDay(text: string): number | undefined {
  return text >= "2000-01-01" && isoDay.safeParse(text).success ? Date.parse(text) : undefined;
}

const timeZone = "America/Los_Angeles";
const calendar = new Intl.DateTimeFormat("sv-SE", { timeZone, dateStyle: "short" });
const clock = new Intl.DateTimeFormat("en-US", { timeZone, timeStyle: "medium", hourCycle: "h23" });

export const pacificDay = (ms: number) => calendar.format(ms);

function midnight(day: number): number {
  // At 00:00 UTC it's still the previous afternoon in LA, with the offset for the upcoming midnight.
  const [hours = 0, minutes = 0, seconds = 0] = clock.format(day).split(":").map(Number);
  return day + DAY_MS - ((hours * 60 + minutes) * 60 + seconds) * 1000;
}

export function windowDates({ sinceMs, untilMs }: BillingWindow): string[] {
  const dates: string[] = [];
  const end = Date.parse(pacificDay(untilMs));
  for (let day = Date.parse(pacificDay(sinceMs)); day <= end; day += DAY_MS) {
    dates.push(new Date(day).toISOString().slice(0, 10));
  }
  return dates;
}

export const retentionRisk = (window: BillingWindow, nowMs: number) =>
  nowMs - window.sinceMs > RETENTION_DAYS * DAY_MS;

export function resolveWindow(
  flags: { since: string | undefined; until: string | undefined },
  nowMs: number,
): BillingWindow | undefined {
  const untilDay = flags.until === undefined ? undefined : parseDay(flags.until);
  const sinceDay = flags.since === undefined ? undefined : parseDay(flags.since);
  if (
    (flags.until !== undefined && untilDay === undefined) ||
    (flags.since !== undefined && sinceDay === undefined)
  ) {
    return undefined;
  }
  const untilMs = untilDay === undefined ? nowMs : midnight(untilDay + DAY_MS) - 1;
  const sinceMs = midnight(sinceDay ?? (untilDay ?? Date.parse(pacificDay(nowMs))) - 29 * DAY_MS);
  return sinceMs > untilMs ? undefined : { sinceMs, untilMs };
}
