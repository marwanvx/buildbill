import { HttpResponse, http } from "msw";
import { fixtureBody } from "./fixture-body.ts";

export { fixtureBody };
export const API = "https://mock-vercel.test";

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
