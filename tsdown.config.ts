import { defineConfig } from "tsdown";

export default defineConfig({
  entry: { index: "src/cli/index.ts" },
  format: "esm",
  platform: "node",
  target: "node22",
  clean: true,
  publint: { level: "error" },
  // attw off: bin-only package, no exports or types; enabling it fails with "Package has no types"
  attw: false,
});
