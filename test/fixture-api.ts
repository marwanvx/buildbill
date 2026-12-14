import { readFileSync } from "node:fs";
import { HttpResponse, http } from "msw";
import { z } from "zod";

export const API = "https://mock-vercel.test";

const fixtureFile = z.looseObject({ source: z.string(), body: z.json() });
export function fixtureBody(name: string) {
  const raw: unknown = JSON.parse(
    readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"),
  );
  return fixtureFile.parse(raw).body;
}

export const whoamiOk = http.get(`${API}/v2/user`, () =>
  HttpResponse.json(fixtureBody("user/whoami")),
);

export const listPage = (name: string) =>
  http.get(`${API}/v7/deployments`, () => HttpResponse.json(fixtureBody(name)));
export const listEmpty = listPage("list/empty");

// uid dpl_<name> is the detail body test/fixtures/inspect/<name>.json (as the list fixtures say).
export const detailByUid = http.get(`${API}/v13/deployments/:uid`, ({ params }) =>
  HttpResponse.json(fixtureBody(`inspect/${String(params.uid).replace(/^dpl_/, "")}`)),
);
