import { readFileSync } from "node:fs";
import { z } from "zod";

const fixtureFile = z.looseObject({ source: z.string(), body: z.json() });
export function fixtureBody(name: string) {
  const raw: unknown = JSON.parse(
    readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"),
  );
  return fixtureFile.parse(raw).body;
}
