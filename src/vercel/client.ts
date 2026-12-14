import { setTimeout as wait } from "node:timers/promises";

// GET-only Vercel API client. Retry rules ported from the Vercel CLI (cli/src/util/client.ts, Client.fetch, lines 765-851) and async-retry@1.1.3.
const DEFAULT_BASE_URL = "https://api.vercel.com";

export type Fetch = typeof fetch;

// A team is named by its id or by its slug, never both.
export type TeamScope = { teamId: string } | { slug: string };

export type ClientOptions = {
  token: string;
  baseUrl?: string;
  fetch?: Fetch;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
  timeoutMs?: number;
  retries?: number;
} & ({ teamId?: string; slug?: never } | { slug?: string; teamId?: never });

type VercelErrorKind = "http" | "timeout" | "network" | "invalid-json" | "method" | "path";

// Only the method, path (no query) and status: never the token, headers, URL or response body.
export class VercelApiError extends Error {
  readonly kind: VercelErrorKind;
  readonly method: string;
  readonly path: string;
  readonly status: number | undefined;
  finalStatus: number | undefined;

  constructor(kind: VercelErrorKind, method: string, path: string, status?: number) {
    const bare = path.split("?")[0] ?? path;
    super(`${method} ${bare} failed: ${kind}${status === undefined ? "" : ` ${status}`}`);
    this.name = "VercelApiError";
    this.kind = kind;
    this.method = method;
    this.path = bare;
    this.status = status;
    this.finalStatus = status;
  }
}

// CLI: 30_000 * Math.random() skew added to every Retry-After wait, so clients do not stampede one rate-limit bucket.
const SKEW_MS = 30_000;
// retry@0.10.1 defaults the CLI inherits (it sets only retries and maxTimeout): minTimeout 1 s, factor 2, no randomize.
const MIN_TIMEOUT_MS = 1_000;
const FACTOR = 2;
// shortcut: a Retry-After wait over 5 minutes fails instead of hanging; raise it if Vercel asks for longer.
const MAX_WAIT_MS = 300_000;

// Port of errors-ts.ts parseRetryAfterHeaderAsMillis: whole or fractional seconds, else an HTTP date; a past date is 0.
function parseRetryAfter(header: string): number | undefined {
  let ms = Number(header) * 1000;
  if (Number.isNaN(ms)) {
    ms = Date.parse(header) - Date.now();
    if (Number.isNaN(ms)) return undefined;
  }
  return Math.max(ms, 0);
}

// Port of APIError.retryAfterMs: only 429 and 503 carry one, and a 429 without a readable header means "retry now".
function retryAfterMs(res: Response): number | undefined {
  if (res.status !== 429 && res.status !== 503) return undefined;
  const header = res.headers.get("retry-after");
  const parsed = header ? parseRetryAfter(header) : undefined;
  return parsed ?? (res.status === 429 ? 0 : undefined);
}

// Port of retry_operation.js mainError: the most frequent message wins, a tie goes to the latest error.
function mainError(errors: VercelApiError[]): VercelApiError {
  const counts = new Map<string, number>();
  let main = errors[0];
  let mainCount = 0;
  for (const e of errors) {
    const count = (counts.get(e.message) ?? 0) + 1;
    counts.set(e.message, count);
    if (count >= mainCount) {
      main = e;
      mainCount = count;
    }
  }
  if (main === undefined) throw new Error("mainError needs at least one error");
  return main;
}

type Attempt =
  | { kind: "ok"; text: string; status: number }
  | { kind: "retry"; error: VercelApiError; waitMs: number | undefined };

export type Client = ReturnType<typeof createClient>;

export function createClient(opts: ClientOptions) {
  const doFetch = opts.fetch ?? ((...args: Parameters<Fetch>) => globalThis.fetch(...args));
  const random = opts.random ?? Math.random;
  const timeoutMs = opts.timeoutMs ?? 30_000;
  // CLI: async-retry with retries = 3, so 4 attempts.
  const retries = opts.retries ?? 3;
  const baseUrl = new URL(opts.baseUrl ?? DEFAULT_BASE_URL);

  // Throws (no retry) for a timeout, a 4xx without Retry-After and a wait over MAX_WAIT_MS, as client.ts Client.fetch bails.
  async function attempt(
    url: URL,
    method: string,
    path: string,
    signal?: AbortSignal,
  ): Promise<Attempt> {
    let res: Response;
    try {
      const timeout = AbortSignal.timeout(timeoutMs);
      res = await doFetch(url, {
        method: "GET",
        headers: { authorization: `Bearer ${opts.token}` },
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      if (res.ok) return { kind: "ok", text: await res.text(), status: res.status };
    } catch (err) {
      signal?.throwIfAborted();
      // A dead timeout signal would only reject again, so it bails; any other network error is retried.
      const timedOut =
        err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
      const error = new VercelApiError(timedOut ? "timeout" : "network", method, path);
      if (timedOut) throw error;
      return { kind: "retry", error, waitMs: undefined };
    }
    await res.body?.cancel();
    const error = new VercelApiError("http", method, path, res.status);
    const waitMs = retryAfterMs(res);
    if (waitMs !== undefined ? waitMs > MAX_WAIT_MS : res.status >= 400 && res.status < 500) {
      throw error;
    }
    return { kind: "retry", error, waitMs };
  }

  async function request(method: string, path: string, signal?: AbortSignal): Promise<unknown> {
    if (method !== "GET") throw new VercelApiError("method", method, path);
    // A path like "https://evil" or "//evil" would send the token to another host.
    if (!/^\/(?!\/)/.test(path)) throw new VercelApiError("path", method, "(invalid)");
    const url = new URL(path, baseUrl);
    if (url.origin !== baseUrl.origin) throw new VercelApiError("path", method, "(invalid)");
    if (!url.searchParams.has("teamId") && !url.searchParams.has("slug")) {
      if (opts.teamId !== undefined) url.searchParams.set("teamId", opts.teamId);
      else if (opts.slug !== undefined) url.searchParams.set("slug", opts.slug);
    }
    const sleep = opts.sleep ?? ((ms: number) => wait(ms, undefined, { signal }));
    const errors: VercelApiError[] = [];
    for (let n = 0; ; n++) {
      signal?.throwIfAborted();
      const out = await attempt(url, method, path, signal);
      if (out.kind === "ok") {
        try {
          return JSON.parse(out.text);
        } catch {
          throw new VercelApiError("invalid-json", method, path, out.status);
        }
      }
      errors.push(out.error);
      if (n >= retries) {
        const error = mainError(errors);
        error.finalStatus = out.error.status;
        throw error;
      }
      // CLI order: Retry-After plus skew first, then async-retry's own backoff.
      if (out.waitMs !== undefined) await sleep(out.waitMs + SKEW_MS * random());
      await sleep(MIN_TIMEOUT_MS * FACTOR ** n);
    }
  }

  return { request };
}
