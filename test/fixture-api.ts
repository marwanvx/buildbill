import { HttpResponse, http } from "msw";
import { fixtureBody as readBody } from "../src/fixture-body.ts";

const bodies = new Map<string, ReturnType<typeof readBody>>();

export function fixtureBody(name: string) {
  let body = bodies.get(name);
  if (body === undefined) {
    body = readBody(name);
    bodies.set(name, body);
  }
  return structuredClone(body);
}

export const API = "https://mock-vercel.test";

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
