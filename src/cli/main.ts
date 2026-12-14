import { parseArgs } from "node:util";
import { type AuthDeps, discoverToken } from "../vercel/auth.ts";
import { type ClientOptions, createClient, VercelApiError } from "../vercel/client.ts";
import { fetchUsername } from "../vercel/user.ts";

export interface CliDeps {
  version: string;
  stdout(text: string): void;
  stderr(text: string): void;
  auth: AuthDeps;
  /** test seams of the HTTP client: no real sleeping or waiting */
  client?: Pick<ClientOptions, "sleep" | "timeoutMs" | "retries">;
}

const USAGE = `Usage: buildbill [options]

Shows where a Vercel team's Build CPU bill went (beta: this version only checks that you are signed in).

Options:
  --api <url>  Vercel API base URL, for testing against a mock
  --version    Print the version
  --help       Print this help

The token comes from VERCEL_TOKEN or from \`vercel login\`. It is never accepted as a flag.
`;

function describe(err: VercelApiError): string {
  const { kind, status } = err;
  switch (kind) {
    case "http":
      if (status === 401 || status === 403)
        return `Vercel rejected the token (HTTP ${status}). Run \`vercel login\` again or check VERCEL_TOKEN.`;
      if (status === 429)
        return "Vercel is rate limiting requests (HTTP 429) and kept doing so after retries; try again later.";
      if (status !== undefined && status >= 500)
        return `Vercel had a server error (HTTP ${status}); try again later.`;
      return `Vercel answered HTTP ${status}.`;
    case "timeout":
      return "Vercel did not answer in time; try again later.";
    case "network":
      return "Could not reach Vercel (network error).";
    case "invalid-json":
      return "Vercel sent a response that is not JSON.";
    case "method":
    case "path":
      return `Internal error (${kind}).`;
    default: {
      const _exhaustive: never = kind;
      return _exhaustive;
    }
  }
}

// Returns the exit code; all output goes through deps so tests capture it. No error text ever includes the token.
function parseFlags(argv: readonly string[]) {
  try {
    return parseArgs({
      args: [...argv],
      options: {
        help: { type: "boolean" },
        version: { type: "boolean" },
        api: { type: "string" },
        // declared only to refuse it with a clear message
        token: { type: "string" },
      },
      strict: true,
      allowPositionals: false,
    }).values;
  } catch {
    return undefined;
  }
}

// Returns the exit code; all output goes through deps so tests capture it. No message ever includes the token.
export async function main(argv: readonly string[], deps: CliDeps): Promise<number> {
  const values = parseFlags(argv);
  if (values === undefined) {
    // parseArgs messages quote the offending argument, which could be a token typed in the wrong place.
    deps.stderr(`buildbill: unknown option or argument\n\n${USAGE}`);
    return 2;
  }

  if (values.help) {
    deps.stdout(USAGE);
    return 0;
  }
  if (values.version) {
    deps.stdout(`${deps.version}\n`);
    return 0;
  }
  if (values.token !== undefined) {
    deps.stderr(
      "buildbill: a token is never accepted as a flag (it would stay in your shell history). Set VERCEL_TOKEN or run `vercel login`.\n",
    );
    return 2;
  }
  if (values.api !== undefined && !URL.canParse(values.api)) {
    deps.stderr("buildbill: --api needs a full URL such as http://127.0.0.1:3000\n");
    return 2;
  }

  const found = await discoverToken(deps.auth);
  if (found.kind === "none") {
    deps.stderr(`buildbill: no Vercel token found. ${found.hint}\n`);
    return 2;
  }
  if (found.expired) {
    deps.stderr("buildbill: your Vercel login has expired. Run `vercel login` again.\n");
    return 2;
  }

  const client = createClient({
    token: found.token,
    ...(values.api === undefined ? {} : { baseUrl: values.api }),
    ...deps.client,
  });
  try {
    const username = await fetchUsername(client);
    const who =
      username === undefined ? "signed in (username unavailable)" : `signed in as ${username}`;
    deps.stdout(
      `buildbill ${deps.version} (beta): ${who}; reports arrive in the next milestone.\n`,
    );
    return 0;
  } catch (err) {
    // Only the error class name, as a stack or message of an unknown error is not known to be token-free.
    deps.stderr(
      `buildbill: ${err instanceof VercelApiError ? describe(err) : `unexpected error (${err instanceof Error ? err.name : "unknown"})`}\n`,
    );
    return 1;
  }
}
