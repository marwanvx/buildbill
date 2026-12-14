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

export const DEFAULT_API = "https://api.vercel.com";

export function fixtureHandlers(base: string) {
  const whoamiOk = http.get(`${base}/v2/user`, () => HttpResponse.json(fixtureBody("user/whoami")));

  const listPage = (name: string) =>
    http.get(`${base}/v7/deployments`, () => HttpResponse.json(fixtureBody(name)));
  const listEmpty = listPage("list/empty");

  // uid dpl_<name> is the detail body test/fixtures/inspect/<name>.json (as the list fixtures say).
  const detailByUid = http.get(`${base}/v13/deployments/:uid`, ({ params }) =>
    HttpResponse.json(fixtureBody(`inspect/${String(params.uid).replace(/^dpl_/, "")}`)),
  );
  return { whoamiOk, listPage, listEmpty, detailByUid };
}

export const { whoamiOk, listPage, listEmpty, detailByUid } = fixtureHandlers(API);
