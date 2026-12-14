// GET-only Vercel API client. Retry rules ported from the Vercel CLI (cli/src/util/client.ts, Client.fetch, lines 765-851).
const DEFAULT_BASE_URL = "https://api.vercel.com";

export type Fetch = typeof fetch;

export type ClientOptions = {
  token: string;
  baseUrl?: string;
  teamId?: string;
  fetch?: Fetch;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
  timeoutMs?: number;
  retries?: number;
};

export type VercelErrorKind = "http" | "timeout" | "network" | "invalid-json" | "method" | "path";

// Only the method, path (no query) and status: never the token, headers, URL or response body.
export class VercelApiError extends Error {
  readonly kind: VercelErrorKind;
  readonly method: string;
  readonly path: string;
  readonly status: number | undefined;

  constructor(kind: VercelErrorKind, method: string, path: string, status?: number) {
    super(
      `${method} ${path.split("?")[0]} failed: ${kind}${status === undefined ? "" : ` ${status}`}`,
    );
    this.name = "VercelApiError";
    this.kind = kind;
    this.method = method;
    this.path = path.split("?")[0] ?? path;
    this.status = status;
  }
}

// CLI: 30_000 * Math.random() skew added to every Retry-After wait, so clients do not stampede one rate-limit bucket.
const SKEW_MS = 30_000;
// shortcut: Retry-After is read as whole seconds (no HTTP-date) and a wait over 5 minutes fails instead of hanging; extend if Vercel sends either.
const MAX_WAIT_MS = 300_000;

function retryAfterMs(res: Response): number | undefined {
  const header = res.headers.get("retry-after");
  if (header === null || !/^\d+$/.test(header)) return undefined;
  const ms = Number(header) * 1000;
  return ms <= MAX_WAIT_MS ? ms : undefined;
}

export function createClient(opts: ClientOptions) {
  const doFetch = opts.fetch ?? ((...args: Parameters<Fetch>) => globalThis.fetch(...args));
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const random = opts.random ?? Math.random;
  const timeoutMs = opts.timeoutMs ?? 30_000;
  // CLI: async-retry with retries = 3, so 4 attempts.
  const retries = opts.retries ?? 3;
  const baseUrl = opts.baseUrl ?? DEFAULT_BASE_URL;

  async function attempt(url: URL, method: string, path: string): Promise<Response> {
    try {
      return await doFetch(url, {
        method: "GET",
        headers: { authorization: `Bearer ${opts.token}` },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      // Not retried, as in the CLI: a dead timeout signal would only reject again.
      const timedOut =
        err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
      throw new VercelApiError(timedOut ? "timeout" : "network", method, path);
    }
  }

  async function request(method: string, path: string): Promise<unknown> {
    if (method !== "GET") throw new VercelApiError("method", method, path);
    // A path like "https://evil" or "//evil" would send the token to another host.
    if (!/^\/(?!\/)/.test(path)) throw new VercelApiError("path", method, "(invalid)");
    const url = new URL(path, baseUrl);
    if (opts.teamId !== undefined && !url.searchParams.has("teamId")) {
      url.searchParams.set("teamId", opts.teamId);
    }
    for (let n = 0; ; n++) {
      const res = await attempt(url, method, path);
      if (res.ok) {
        try {
          return await res.json();
        } catch {
          throw new VercelApiError("invalid-json", method, path, res.status);
        }
      }
      await res.body?.cancel();
      // CLI: only a 429 carrying Retry-After is retried; any other 4xx bails at once.
      const wait = res.status === 429 ? retryAfterMs(res) : undefined;
      if (wait === undefined || n >= retries)
        throw new VercelApiError("http", method, path, res.status);
      await sleep(wait + SKEW_MS * random());
    }
  }

  return { request };
}
