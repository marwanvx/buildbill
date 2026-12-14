import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import {
  type AuthDeps,
  discoverToken,
  globalConfigDir,
  NO_TOKEN_HINT,
  systemDeps,
} from "../src/vercel/auth.ts";

// In-memory machine: files and directories are listed, the keyring is a map or a failure.
function machine(
  over: Partial<AuthDeps> & {
    files?: Record<string, string>;
    dirs?: string[];
    ring?: Record<string, string> | "unavailable";
  } = {},
): AuthDeps {
  const { files = {}, dirs = [], ring = {}, ...rest } = over;
  return {
    platform: "linux",
    env: {},
    homedir: "/home/u",
    isDirectory: (d) => dirs.includes(d),
    readFile: (f) => files[f],
    keyring: async (account) => {
      if (ring === "unavailable") throw new Error("keyring unavailable");
      return ring[account] ?? null;
    },
    nowMs: () => 1_000_000_000_000,
    ...rest,
  };
}

// Shape of the auth.json in the Vercel CLI test "auto storage reads existing auth.json credentials"
// (cli-auth/credentials-store.test.ts).
const authJson = (extra: object = {}) =>
  JSON.stringify({
    "// Note": "This is your Vercel credentials file. DO NOT SHARE!",
    userId: "user_123",
    token: "file-token",
    refreshToken: "refresh-token",
    ...extra,
  });
const ringValue = (token: string) => JSON.stringify({ userId: "user_123", token });

describe("config dir per OS (xdg-app-paths com.vercel.cli, legacy ~/.now)", () => {
  const cases: [string, Partial<AuthDeps>, string][] = [
    ["linux default", { platform: "linux" }, "/home/u/.local/share/com.vercel.cli"],
    [
      "linux XDG_DATA_HOME",
      { platform: "linux", env: { XDG_DATA_HOME: "/x" } },
      "/x/com.vercel.cli",
    ],
    ["macos default", { platform: "darwin" }, "/home/u/Library/Application Support/com.vercel.cli"],
    [
      "windows APPDATA",
      { platform: "win32", homedir: "C:\\Users\\u", env: { APPDATA: "C:\\Roam" } },
      "C:\\Roam\\com.vercel.cli\\Data",
    ],
    [
      "windows without APPDATA",
      { platform: "win32", homedir: "C:\\Users\\u" },
      "C:\\Users\\u\\AppData\\Roaming\\com.vercel.cli\\Data",
    ],
    [
      "windows XDG_DATA_HOME",
      { platform: "win32", homedir: "C:\\Users\\u", env: { XDG_DATA_HOME: "D:\\d" } },
      "D:\\d\\com.vercel.cli",
    ],
  ];
  test.each(cases)("%s", (_name, over, expected) => {
    expect(globalConfigDir(machine(over))).toBe(expected);
  });

  test("the first existing directory wins: XDG_DATA_DIRS entry, then ~/.now, then legacy 'now'", () => {
    const env = { XDG_DATA_DIRS: "/a:/b" };
    expect(globalConfigDir(machine({ env, dirs: ["/b/com.vercel.cli"] }))).toBe(
      "/b/com.vercel.cli",
    );
    expect(globalConfigDir(machine({ env, dirs: ["/home/u/.now", "/b/com.vercel.cli"] }))).toBe(
      "/b/com.vercel.cli",
    );
    expect(globalConfigDir(machine({ env, dirs: ["/home/u/.now"] }))).toBe("/home/u/.now");
    expect(globalConfigDir(machine({ dirs: ["/home/u/.local/share/now"] }))).toBe(
      "/home/u/.local/share/now",
    );
  });

  test("windows splits XDG_DATA_DIRS on semicolons", () => {
    const d = machine({
      platform: "win32",
      homedir: "C:\\Users\\u",
      env: { XDG_DATA_DIRS: "C:\\a;C:\\b" },
      dirs: ["C:\\b\\com.vercel.cli"],
    });
    expect(globalConfigDir(d)).toBe("C:\\b\\com.vercel.cli");
  });
});

describe("token discovery", () => {
  const dir = "/home/u/.local/share/com.vercel.cli";
  const auth = `${dir}/auth.json`;
  const config = `${dir}/config.json`;
  // cli-auth getKeyringAccount: "cli:" + first 16 hex chars of sha256("/home/u/.local/share/com.vercel.cli/auth.json")
  const account = "cli:0739111b8c5595af";

  test("No token: neither env nor auth file gives the hint", async () => {
    const r = await discoverToken(machine());
    expect(r).toEqual({ kind: "none", hint: NO_TOKEN_HINT });
    expect(NO_TOKEN_HINT).toContain("vercel login");
    expect(NO_TOKEN_HINT).toContain("VERCEL_TOKEN");
  });

  test("Token from the Vercel CLI auth file", async () => {
    const r = await discoverToken(machine({ dirs: [dir], files: { [auth]: authJson() } }));
    expect(r).toEqual({ kind: "token", token: "file-token", source: "auth-file", expired: false });
  });

  test("VERCEL_TOKEN beats the auth file", async () => {
    const r = await discoverToken(
      machine({ env: { VERCEL_TOKEN: "env-token" }, dirs: [dir], files: { [auth]: authJson() } }),
    );
    expect(r).toMatchObject({ token: "env-token", source: "env" });
  });

  test("an empty VERCEL_TOKEN counts as unset", async () => {
    const r = await discoverToken(
      machine({ env: { VERCEL_TOKEN: "" }, dirs: [dir], files: { [auth]: authJson() } }),
    );
    expect(r).toMatchObject({ token: "file-token", source: "auth-file" });
  });

  test("a BOM before the JSON is ignored", async () => {
    const r = await discoverToken(
      machine({ files: { [auth]: `\uFEFF${authJson()}` }, dirs: [dir] }),
    );
    expect(r).toMatchObject({ token: "file-token" });
  });

  test.each([
    ["malformed JSON", "{"],
    ["a JSON array", "[]"],
    ["wrong-typed token", JSON.stringify({ token: 42 })],
    ["empty token", JSON.stringify({ token: "" })],
    ["only a refresh token", JSON.stringify({ refreshToken: "secret-refresh" })],
  ])("auth.json with %s gives none and echoes nothing", async (_name, body) => {
    const r = await discoverToken(machine({ files: { [auth]: body }, dirs: [dir] }));
    expect(r).toEqual({ kind: "none", hint: NO_TOKEN_HINT });
    expect(JSON.stringify(r)).not.toContain("secret-refresh");
  });

  test("an expired token is returned and flagged (expiresAt is in seconds)", async () => {
    const r = await discoverToken(
      machine({ dirs: [dir], files: { [auth]: authJson({ expiresAt: 999_999_999 }) } }),
    );
    expect(r).toMatchObject({ token: "file-token", expired: true });
    const fresh = await discoverToken(
      machine({ dirs: [dir], files: { [auth]: authJson({ expiresAt: 1_000_000_000 }) } }),
    );
    expect(fresh).toMatchObject({ expired: false });
  });

  test("the legacy ~/.now directory is used", async () => {
    const r = await discoverToken(
      machine({ dirs: ["/home/u/.now"], files: { "/home/u/.now/auth.json": authJson() } }),
    );
    expect(r).toMatchObject({ token: "file-token" });
  });

  describe("keyring (credentials-store.test.ts storage modes)", () => {
    test("file mode reads auth.json even when the keyring holds another token", async () => {
      const r = await discoverToken(
        machine({
          dirs: [dir],
          files: { [auth]: authJson() },
          ring: { [account]: ringValue("ring") },
        }),
      );
      expect(r).toMatchObject({ token: "file-token", source: "auth-file" });
    });

    test("file mode falls back to the keyring when auth.json holds only expiresAt", async () => {
      const r = await discoverToken(
        machine({
          dirs: [dir],
          files: { [auth]: JSON.stringify({ expiresAt: 123 }) },
          ring: { [account]: ringValue("ring") },
        }),
      );
      expect(r).toMatchObject({ token: "ring", source: "keyring" });
    });

    test("file mode with no auth.json falls back to the keyring", async () => {
      const r = await discoverToken(machine({ ring: { [account]: ringValue("ring") } }));
      expect(r).toMatchObject({ token: "ring", source: "keyring" });
    });

    test("config.json credStorage keyring reads the keyring first", async () => {
      const r = await discoverToken(
        machine({
          dirs: [dir],
          files: { [config]: JSON.stringify({ credStorage: "keyring" }), [auth]: authJson() },
          ring: { [account]: ringValue("ring") },
        }),
      );
      expect(r).toMatchObject({ token: "ring", source: "keyring" });
    });

    test("keyring mode with an empty keyring reads auth.json", async () => {
      const r = await discoverToken(
        machine({
          env: { VERCEL_TOKEN_STORAGE: "keyring" },
          dirs: [dir],
          files: { [auth]: authJson() },
        }),
      );
      expect(r).toMatchObject({ token: "file-token", source: "auth-file" });
    });

    test("VERCEL_TOKEN_STORAGE overrides config.json", async () => {
      const r = await discoverToken(
        machine({
          env: { VERCEL_TOKEN_STORAGE: "file" },
          dirs: [dir],
          files: { [config]: JSON.stringify({ credStorage: "keyring" }), [auth]: authJson() },
          ring: { [account]: ringValue("ring") },
        }),
      );
      expect(r).toMatchObject({ source: "auth-file" });
    });

    test("an invalid VERCEL_TOKEN_STORAGE or a malformed config.json does not crash", async () => {
      const r = await discoverToken(
        machine({
          env: { VERCEL_TOKEN_STORAGE: "keychain" },
          dirs: [dir],
          files: { [config]: "{", [auth]: authJson() },
        }),
      );
      expect(r).toMatchObject({ token: "file-token" });
    });

    test.each(["auto", "keyring"])(
      "%s mode falls back to auth.json when the keyring is unavailable",
      async (mode) => {
        const r = await discoverToken(
          machine({
            env: { VERCEL_TOKEN_STORAGE: mode },
            dirs: [dir],
            files: { [auth]: authJson() },
            ring: "unavailable",
          }),
        );
        expect(r).toMatchObject({ token: "file-token", source: "auth-file" });
      },
    );

    test("an unavailable keyring and no file gives none", async () => {
      const r = await discoverToken(machine({ ring: "unavailable" }));
      expect(r.kind).toBe("none");
    });

    test("malformed keyring content gives none", async () => {
      const r = await discoverToken(machine({ ring: { [account]: "not json secret-ring" } }));
      expect(r).toEqual({ kind: "none", hint: NO_TOKEN_HINT });
    });
  });
});

describe("real disk and keyring", () => {
  const tmp: string[] = [];
  afterEach(() => {
    for (const d of tmp.splice(0)) rmSync(d, { recursive: true, force: true });
  });

  test("reads auth.json under XDG_DATA_HOME on this OS and never throws on the real keyring", async () => {
    const root = mkdtempSync(join(tmpdir(), "buildbill-auth-"));
    tmp.push(root);
    const real = systemDeps();
    const env = { XDG_DATA_HOME: root, VERCEL_TOKEN_STORAGE: "keyring" };
    expect(await discoverToken({ ...real, env })).toMatchObject({ kind: "none" });

    mkdirSync(join(root, "com.vercel.cli"));
    writeFileSync(join(root, "com.vercel.cli", "auth.json"), authJson());
    expect(await discoverToken({ ...real, env })).toMatchObject({
      kind: "token",
      token: "file-token",
      source: "auth-file",
    });
  });
});
