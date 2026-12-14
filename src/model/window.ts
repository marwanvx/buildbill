const DAY_MS = 86_400_000;

export type BillingWindow = { sinceMs: number; untilMs: number };

function parseDay(text: string): number | undefined {
  const ms = Date.parse(`${text}T00:00:00Z`);
  if (!Number.isFinite(ms) || ms < Date.UTC(2000, 0, 1)) return undefined;
  // The round trip rejects what Date.parse repairs, such as 2026-02-30.
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && new Date(ms).toISOString().startsWith(text)
    ? ms
    : undefined;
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
  nowMs - window.sinceMs > 30 * DAY_MS;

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
