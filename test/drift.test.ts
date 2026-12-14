import { readdirSync, readFileSync } from "node:fs";
import fc from "fast-check";
import { HttpResponse, http } from "msw";
import { afterEach, describe, expect, test } from "vitest";
import { UNREADABLE_TARGET } from "../src/model/build.ts";
import type { Client } from "../src/vercel/client.ts";
import { parseDeploymentBilling } from "../src/vercel/deployment.ts";
import { DeploymentListError, listDeployments } from "../src/vercel/deployments.ts";
import { FIELDS } from "../src/vercel/fields.ts";
import { API, at, fixtureBody, isRecord, run, tempMachine, useMockApi } from "./harness.ts";

const api = useMockApi();
const machine = tempMachine({ VERCEL_TOKEN: "t" });
afterEach(machine.cleanup);

const dir = new URL("./fixtures/inspect/", import.meta.url);
const STRING_LEAVES = new Set([
  "resourceConfig.buildMachine.purchaseType",
  "resourceConfig.buildMachine.machineSelectionType",
  "readyState",
]);
const leaves = FIELDS.map((f) => f.path).filter(
  (p) => !FIELDS.some((f) => f.path.startsWith(`${p}.`)),
);
// The registered list-item leaves (target is a string or null, the others strings); uid and createdAt have their own tests.
const LIST_LEAVES = leaves
  .filter((p) => p.startsWith("deployments."))
  .map((p) => p.slice("deployments.".length))
  .filter((p) => p !== "uid" && p !== "createdAt");

// Every key path under root; the root itself is [].
function paths(node: unknown, prefix: string[] = []): string[][] {
  if (!isRecord(node) && !Array.isArray(node)) return [prefix];
  return [prefix, ...Object.entries(node).flatMap(([k, value]) => paths(value, [...prefix, k]))];
}

type Op = { kind: "remove" | "null" | "retype" | "add"; pick: number; value: unknown };

const op = fc.record({
  kind: fc.constantFrom("remove", "null", "retype", "add"),
  pick: fc.nat(),
  value: fc.jsonValue(),
});

// Applies the ops to a copy and returns it with the unknown keys it added ([...container, key]).
function drift(body: unknown, ops: readonly Op[]) {
  const copy: unknown = structuredClone(body);
  const added: string[][] = [];
  ops.forEach((o, i) => {
    const all = paths(copy);
    const target = all[o.pick % all.length] ?? [];
    if (o.kind === "add") {
      const node = at(copy, target);
      if (isRecord(node)) {
        node[`unknown_${i}`] = i;
        added.push([...target, `unknown_${i}`]);
      }
      return;
    }
    const parent = at(copy, target.slice(0, -1));
    const key = target.at(-1);
    if (!isRecord(parent) || key === undefined) return;
    if (o.kind === "remove") delete parent[key];
    else parent[key] = o.kind === "null" ? null : structuredClone(o.value);
  });
  return { copy, added };
}

function expected(body: unknown, path: string) {
  const v = at(body, path.split("."));
  if (STRING_LEAVES.has(path)) return typeof v === "string" ? v : undefined;
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

describe.each(readdirSync(dir).filter((n) => n.endsWith(".json")))("drift of %s", (name) => {
  const wrapper: unknown = JSON.parse(readFileSync(new URL(name, dir), "utf8"));
  const body = isRecord(wrapper) ? wrapper.body : undefined;

  test("never throws; broken values are unavailable, intact ones and unknown keys survive", () => {
    fc.assert(
      fc.property(fc.array(op, { maxLength: 8 }), (ops) => {
        const { copy, added } = drift(body, ops);
        const parsed = parseDeploymentBilling(copy);
        for (const path of leaves) {
          expect(at(parsed, path.split("."))).toEqual(expected(copy, path));
        }
        for (const path of added) {
          const still = at(copy, path);
          // Billing drops malformed fields wholesale, including arrays where objects belong.
          const discarded = FIELDS.some(
            ({ path: field }) =>
              path.join(".").startsWith(`${field}.`) &&
              (leaves.includes(field) || Array.isArray(at(copy, field.split(".")))),
          );
          if (still !== undefined && !discarded) expect(at(parsed, path)).toEqual(still);
        }
      }),
      { numRuns: 300 },
    );
  });
});

test("any JSON value as the whole body never throws", () => {
  fc.assert(fc.property(fc.jsonValue(), (v) => void parseDeploymentBilling(v)));
});

test("the drift generator really breaks things (failure proof)", () => {
  const body = { duration: { timeForBilling: 5 } };
  const { copy } = drift(body, [{ kind: "null", pick: 2, value: 0 }]);
  expect(copy).toEqual({ duration: { timeForBilling: null } });
  expect(parseDeploymentBilling(copy)?.duration?.timeForBilling).toBeUndefined();
});

describe.each(
  readdirSync(new URL("./fixtures/list/", import.meta.url)).map((n) => n.replace(/\.json$/, "")),
)("drift of list page %s", (name) => {
  const body = fixtureBody(`list/${name}`);
  const since = Date.UTC(2020, 0, 1);
  const until = Date.UTC(2020, 11, 31);

  test("listDeployments throws nothing but DeploymentListError", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(op, { maxLength: 8 }), async (ops) => {
        const { copy } = drift(body, ops);
        const client: Client = { request: async () => copy };
        try {
          const list = await listDeployments({
            client,
            sinceMs: since,
            untilMs: until,
            sleep: async () => {},
          });
          expect(list.deployments.every((d) => d.createdAt >= since && d.createdAt <= until)).toBe(
            true,
          );
        } catch (err) {
          expect(err).toBeInstanceOf(DeploymentListError);
        }
      }),
      { numRuns: 300 },
    );
  });

  test("registered attribution leaves are the intact string (or null target) or unavailable, never wrong-typed", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(op, { maxLength: 8 }), async (ops) => {
        const { copy } = drift(body, ops);
        const client: Client = { request: async () => copy };
        const list = await listDeployments({
          client,
          sinceMs: 0,
          untilMs: 1e15,
          sleep: async () => {},
        }).catch((err: unknown) => {
          expect(err).toBeInstanceOf(DeploymentListError);
        });
        const raws = isRecord(copy) && Array.isArray(copy.deployments) ? copy.deployments : [];
        for (const d of list?.deployments ?? []) {
          const matches = raws.filter(
            (r) => at(r, ["uid"]) === d.uid && at(r, ["createdAt"]) === d.createdAt,
          );
          const same = matches.some((r) =>
            LIST_LEAVES.every((p) => {
              const x = at(r, p.split("."));
              if (p === "target" && x != null && (typeof x !== "string" || x === ""))
                return d.target === UNREADABLE_TARGET;
              const want = typeof x === "string" || (p === "target" && x === null) ? x : undefined;
              return at(d, p.split(".")) === want;
            }),
          );
          expect(same).toBe(true);
        }
      }),
      { numRuns: 300 },
    );
  });

  test("the CLI exits 0 or 1 and prints no stack, whatever the page looks like", async () => {
    let page: unknown = body;
    api.use(
      http.get(
        `${API}/v7/deployments`,
        () =>
          new HttpResponse(JSON.stringify(page), {
            headers: { "content-type": "application/json" },
          }),
      ),
      http.get(`${API}/*`, () => new HttpResponse(null, { status: 404 })),
    );
    await fc.assert(
      fc.asyncProperty(fc.array(op, { maxLength: 8 }), async (ops) => {
        page = drift(body, ops).copy;
        const r = await run(
          ["--api", API, "--team", "acme", "--since", "2020-01-01", "--until", "2020-12-31"],
          machine.auth,
        );
        expect([0, 1]).toContain(r.code);
        expect(r.stderr).not.toContain("    at ");
        if (r.code === 0)
          expect(r.stdout).toMatch(/\d (deployments?|list entr)|No deployments found/);
      }),
      { numRuns: 40 },
    );
  });
});

test("drift damages a nested login without dropping its deployment", async () => {
  const body = fixtureBody("list/attribution");
  const login = ["deployments", "0", "attribution", "gitUser", "login"];
  const pick = paths(body).findIndex((path) => path.join(".") === login.join("."));
  expect(pick).toBeGreaterThan(0);
  const { copy } = drift(body, [{ kind: "null", pick, value: 0 }]);
  expect(at(copy, login)).toBeNull();
  const { deployments } = await listDeployments({
    client: { request: async () => copy },
    sinceMs: 0,
    untilMs: 1e15,
    sleep: async () => {},
  });
  expect(deployments[0]?.uid).toBe("dpl_git-github-production");
  expect(deployments[0]?.attribution?.gitUser?.login).toBeUndefined();
});
