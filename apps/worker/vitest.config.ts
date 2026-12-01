import { defineConfig } from "vitest/config";

// The database is remote, so allow more than the 5 s default
export default defineConfig({
  // Test against the workspace packages' source, not their last build
  ssr: { resolve: { conditions: ["hookflow-source", "node", "development|production"] } },
  test: { testTimeout: 30_000, hookTimeout: 30_000 },
});
