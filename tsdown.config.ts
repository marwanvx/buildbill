import { defineConfig } from "tsdown";

export default defineConfig({
  entry: { index: "src/cli/index.ts" },
  format: "esm",
  platform: "node",
  target: "node22",
  clean: true,
  copy: [
    { from: "src/report/fonts/*", to: "dist/fonts" },
    { from: "test/fixtures/list/attribution.json", to: "dist/fixtures/list" },
    {
      from: "test/fixtures/inspect/{git-github-production,cursor-origin-preview,v0-web-no-billing,cli-staging-minimal}.json",
      to: "dist/fixtures/inspect",
    },
  ],
  publint: { level: "error" },
  // attw off: bin-only package, no exports or types; enabling it fails with "Package has no types"
  attw: false,
});
