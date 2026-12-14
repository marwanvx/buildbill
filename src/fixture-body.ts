import { readFileSync } from "node:fs";
import { z } from "zod";

// The packed CLI ships only the demo fixtures beside the bundle.
const fixtures = new URL(
  import.meta.url.endsWith(".mjs") ? "./fixtures/" : "../test/fixtures/",
  import.meta.url,
);
const fixtureFile = z.looseObject({ source: z.string(), body: z.json() });
export function fixtureBody(name: string) {
  const raw: unknown = JSON.parse(readFileSync(new URL(`${name}.json`, fixtures), "utf8"));
  return fixtureFile.parse(raw).body;
}
