#!/usr/bin/env node
import pkg from "../../package.json" with { type: "json" };
import { systemDeps } from "../vercel/auth.ts";
import { main, useColor } from "./main.ts";

process.exitCode = await main(process.argv.slice(2), {
  version: pkg.version,
  color: useColor(process.stdout.isTTY, process.env.NO_COLOR),
  stderrIsTTY: process.stderr.isTTY === true,
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
  auth: systemDeps(),
});
