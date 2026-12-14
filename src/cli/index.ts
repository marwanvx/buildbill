#!/usr/bin/env node
import pkg from "../../package.json" with { type: "json" };
import { systemDeps } from "../vercel/auth.ts";
import { main } from "./main.ts";

process.exitCode = await main(process.argv.slice(2), {
  version: pkg.version,
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
  auth: systemDeps(),
});
