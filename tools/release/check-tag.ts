import pkg from "../../package.json" with { type: "json" };

export function checkTag({ tag, version }: { tag: string | undefined; version: string }) {
  const expected = `v${version}`;
  if (tag !== expected) throw new Error(`Expected ${expected}, got ${tag ?? "no tag"}`);
}

if (import.meta.main) checkTag({ tag: process.argv[2], version: pkg.version });
