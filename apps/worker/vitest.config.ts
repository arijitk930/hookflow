import { defineConfig } from "vitest/config";

// The database is remote, so allow more than the 5 s default
export default defineConfig({ test: { testTimeout: 30_000, hookTimeout: 30_000 } });
