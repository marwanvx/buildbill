import { runDemo } from "./run.ts";

const { code, stdout, stderr } = await runDemo("docs/demo-card.png");
process.stdout.write(stdout);
process.stderr.write(stderr);
process.exitCode = code;
