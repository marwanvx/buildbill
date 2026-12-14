// Usage: node tools/card-bench/bench.ts [outDir]. Prints PNG size and median render ms over 10 renders per renderer.
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { renderSatori, renderTakumi } from "./card.ts";

const outDir = process.argv[2];
const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

for (const [name, render] of [
  ["satori+resvg", renderSatori],
  ["takumi", renderTakumi],
] as const) {
  const t0 = performance.now();
  const first = await render();
  const coldMs = performance.now() - t0;
  const times: number[] = [];
  for (let i = 0; i < 10; i++) {
    const t = performance.now();
    await render();
    times.push(performance.now() - t);
  }
  console.log(
    JSON.stringify({
      name,
      pngBytes: first.length,
      coldMs: Math.round(coldMs),
      medianMs: Math.round(median(times) ?? 0),
      runsMs: times.map(Math.round),
    }),
  );
  if (outDir) await writeFile(join(outDir, `${name.replace("+", "-")}.png`), first);
}
