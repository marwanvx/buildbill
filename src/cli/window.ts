const DAY_MS = 86_400_000;

export type Window = { sinceMs: number; untilMs: number };

function parseDay(text: string): number | undefined {
  const ms = Date.parse(`${text}T00:00:00Z`);
  // The round trip rejects what Date.parse repairs, such as 2026-02-30.
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && new Date(ms).toISOString().startsWith(text)
    ? ms
    : undefined;
}

// UTC days, both inclusive; the default is the 30 days ending now. Undefined means refused input.
export function resolveWindow(
  flags: { since: string | undefined; until: string | undefined },
  nowMs: number,
): Window | undefined {
  const untilDay = flags.until === undefined ? undefined : parseDay(flags.until);
  const sinceDay = flags.since === undefined ? undefined : parseDay(flags.since);
  if (
    (flags.until !== undefined && untilDay === undefined) ||
    (flags.since !== undefined && sinceDay === undefined)
  ) {
    return undefined;
  }
  const untilMs = untilDay === undefined ? nowMs : untilDay + DAY_MS - 1;
  const sinceMs = sinceDay ?? untilMs - 30 * DAY_MS;
  return sinceMs > untilMs ? undefined : { sinceMs, untilMs };
}

export function utcDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}
