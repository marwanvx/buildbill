import { readdirSync, readFileSync } from "node:fs";
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { parseDeploymentBilling } from "../src/vercel/deployment.ts";
import { FIELDS } from "../src/vercel/fields.ts";

const dir = new URL("./fixtures/inspect/", import.meta.url);
const STRING_LEAVES = new Set([
  "resourceConfig.buildMachine.purchaseType",
  "resourceConfig.buildMachine.machineSelectionType",
]);
const leaves = FIELDS.map((f) => f.path).filter(
  (p) => !FIELDS.some((f) => f.path.startsWith(`${p}.`)),
);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function at(value: unknown, path: readonly string[]): unknown {
  let current = value;
  for (const key of path) {
    if (!isRecord(current)) return undefined;
    current = current[key];
  }
  return current;
}

// Every key path under root; the root itself is [].
function paths(node: unknown, prefix: string[] = []): string[][] {
  if (!isRecord(node)) return [prefix];
  return [prefix, ...Object.keys(node).flatMap((k) => paths(node[k], [...prefix, k]))];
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
          // A registered leaf holding an object is replaced as a whole, keys and all.
          const insideLeaf = leaves.some((l) => path.join(".").startsWith(`${l}.`));
          if (still !== undefined && !insideLeaf) expect(at(parsed, path)).toEqual(still);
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
