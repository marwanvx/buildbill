import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { z } from "zod";
import { num, str } from "./lenient.ts";

// Precedence: VERCEL_TOKEN, then the token the Vercel CLI stored (auth.json or OS keyring, per its credStorage).
// Never reads argv: a token on the command line is not accepted (a flag would land in shell history and process lists).
export const NO_TOKEN_HINT = "Run `vercel login` or set VERCEL_TOKEN.";

type TokenSource = "env" | "auth-file" | "keyring";
type TokenDiscovery =
  | { kind: "token"; token: string; source: TokenSource; expired: boolean }
  | { kind: "none"; hint: string };

export interface AuthDeps {
  platform: NodeJS.Platform;
  env: Readonly<Record<string, string | undefined>>;
  homedir: string;
  isDirectory(dir: string): boolean;
  /** undefined: missing or unreadable */
  readFile(file: string): string | undefined;
  /** null: no entry; throws: keyring unavailable */
  keyring(account: string): Promise<string | null>;
  nowMs(): number;
}

const CRED_STORAGE = z.enum(["auto", "file", "keyring"]);
type CredStorage = z.infer<typeof CRED_STORAGE>;

// The token fields of auth.json; unknown keys are kept, wrong types count as absent.
const authFile = z.looseObject({ token: str, refreshToken: str, expiresAt: num });
const globalConfig = z.looseObject({
  credStorage: CRED_STORAGE.optional().catch(undefined),
  currentTeam: str,
});

const pathFor = (d: AuthDeps) => (/^win/i.test(d.platform) ? path.win32 : path.posix);

// Vercel CLI cli-config/src/paths.ts getGlobalPathConfig, with xdg-app-paths@5.1.0 + xdg-portable@7.3.0 dataDirs().
function dataDirs(d: AuthDeps, name: string): string[] {
  const { env } = d;
  const win = /^win/i.test(d.platform);
  const p = pathFor(d);
  const home = d.homedir;
  let first: string;
  if (win) {
    first = env.XDG_DATA_HOME
      ? p.join(env.XDG_DATA_HOME, name)
      : p.join(env.APPDATA || p.join(home, "AppData", "Roaming"), name, "Data");
  } else {
    const fallback = /^darwin$/i.test(d.platform)
      ? p.join(home, "Library", "Application Support")
      : p.join(home, ".local", "share");
    first = p.join(env.XDG_DATA_HOME || fallback, name);
  }
  const extra = env.XDG_DATA_DIRS ? env.XDG_DATA_DIRS.split(p.delimiter) : [];
  return [first, ...extra.map((s) => p.join(s, name))];
}

export function globalConfigDir(d: AuthDeps): string {
  const p = pathFor(d);
  const current = dataDirs(d, "com.vercel.cli");
  const candidates = [...current, p.join(d.homedir, ".now"), ...dataDirs(d, "now")];
  return candidates.find((c) => d.isDirectory(c)) ?? current[0] ?? "";
}

// Vercel CLI cli-config/src/cli-config.ts readJsonFileSync: strip a BOM, parse JSON.
function parseJson(text: string | undefined): unknown {
  if (text === undefined) return undefined;
  try {
    return JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    return undefined;
  }
}

// Vercel CLI cli-config/src/cred-storage.ts getLikelyEffectiveCredStorage: VERCEL_TOKEN_STORAGE, then config.json, else file.
// shortcut: an invalid value falls through to the next level (the CLI throws), because discovery must not crash.
function credStorage(d: AuthDeps, dir: string, p: typeof path.posix): CredStorage {
  const fromEnv = CRED_STORAGE.safeParse(d.env.VERCEL_TOKEN_STORAGE);
  if (fromEnv.success) return fromEnv.data;
  const cfg = globalConfig.safeParse(parseJson(d.readFile(p.join(dir, "config.json"))));
  return (cfg.success ? cfg.data.credStorage : undefined) ?? "file";
}

// Vercel CLI client.ts reads `config.currentTeam` (the team `vercel switch` saved) from the same config.json.
export function savedTeamId(d: AuthDeps = systemDeps()): string | undefined {
  const file = pathFor(d).join(globalConfigDir(d), "config.json");
  const cfg = globalConfig.safeParse(parseJson(d.readFile(file)));
  return (cfg.success ? cfg.data.currentTeam : undefined) || undefined;
}

// Vercel CLI cli-auth/credentials-store.ts getKeyringAccount: "cli:" + 16 hex chars of sha256(auth.json path).
function keyringAccount(authPath: string): string {
  return `cli:${createHash("sha256").update(authPath).digest("hex").slice(0, 16)}`;
}

function usableToken(raw: unknown): { token: string; expiresAt: number | undefined } | undefined {
  const parsed = authFile.safeParse(raw);
  if (!parsed.success || !parsed.data.token) return undefined;
  return { token: parsed.data.token, expiresAt: parsed.data.expiresAt };
}

// Vercel CLI cli-auth/credentials-store.ts CredentialsStore.get: file mode reads auth.json first, keyring and auto
// read the keyring first. shortcut: the first store holding a token wins and nothing is migrated (read-only tool).
export async function discoverToken(d: AuthDeps = systemDeps()): Promise<TokenDiscovery> {
  // Vercel CLI cli/src/index.ts: `else if (process.env.VERCEL_TOKEN)` after the --token flag, which we do not have.
  const fromEnv = d.env.VERCEL_TOKEN;
  if (fromEnv) return { kind: "token", token: fromEnv, source: "env", expired: false };

  const p = pathFor(d);
  const dir = globalConfigDir(d);
  const authPath = p.join(dir, "auth.json");
  const fromFile = () => ({
    source: "auth-file" as const,
    found: usableToken(parseJson(d.readFile(authPath))),
  });
  const fromKeyring = async () => {
    try {
      const raw = await d.keyring(keyringAccount(authPath));
      return { source: "keyring" as const, found: usableToken(parseJson(raw ?? undefined)) };
    } catch {
      return { source: "keyring" as const, found: undefined };
    }
  };

  const stores =
    credStorage(d, dir, p) === "file" ? [fromFile, fromKeyring] : [fromKeyring, fromFile];
  for (const read of stores) {
    const { source, found } = await read();
    if (found) {
      // Vercel CLI cli/src/util/client.ts isValidAccessToken: expiresAt is in seconds.
      const expired =
        found.expiresAt !== undefined && found.expiresAt < Math.floor(d.nowMs() / 1000);
      return { kind: "token", token: found.token, source, expired };
    }
  }
  return { kind: "none", hint: NO_TOKEN_HINT };
}

function readFileOrUndefined(file: string): string | undefined {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return undefined;
  }
}

function isDirectory(dir: string): boolean {
  try {
    return lstatSync(dir).isDirectory();
  } catch {
    return false;
  }
}

// The Vercel CLI's keyring service name and its lazy-loaded @napi-rs/keyring Entry (credentials-store.ts).
async function systemKeyring(account: string): Promise<string | null> {
  try {
    const { Entry } = await import("@napi-rs/keyring");
    return new Entry("com.vercel.vercel-cli", account).getPassword();
  } catch {
    return null;
  }
}

export function systemDeps(): AuthDeps {
  return {
    platform: process.platform,
    env: process.env,
    homedir: homedir(),
    isDirectory,
    readFile: readFileOrUndefined,
    keyring: systemKeyring,
    nowMs: Date.now,
  };
}
