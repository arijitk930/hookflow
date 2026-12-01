import { defineConfig } from "vitest/config";

export default defineConfig({
  // Test against the workspace packages' source, not their last build
  ssr: { resolve: { conditions: ["hookflow-source", "node", "development|production"] } },
  test: {
    // Keep test jobs out of the development queue
    env: { QUEUE_PREFIX: "hookflow-test" },
    globalSetup: "./src/test/globalSetup.ts",
    // The database is remote, so allow more than the 5 s default
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
