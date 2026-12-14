import { fixtureBody } from "../../test/fixture-body.ts";
import type { Fetch } from "../vercel/client.ts";

export const demoLabel =
  "Sample data from the Vercel CLI's test fixtures and Vercel's OpenAPI schema.";

export const demoFetch: Fetch = async (input) => {
  const { pathname } = new URL(input instanceof Request ? input.url : input);
  if (pathname === "/v7/deployments") return Response.json(fixtureBody("list/attribution"));
  const detail = pathname.match(/^\/v13\/deployments\/dpl_([a-z0-9-]+)$/);
  if (detail) return Response.json(fixtureBody(`inspect/${detail[1]}`));
  return new Response(null, { status: 404 });
};
