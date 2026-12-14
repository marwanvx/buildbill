import { configDefaults, defineConfig } from "vitest/config";

// The fetched oracle sources include the Vercel CLI's own tests; they must never run here.
export default defineConfig({
  test: { exclude: [...configDefaults.exclude, "tools/oracle/cache/**"] },
});
