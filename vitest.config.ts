import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    // DB tests share one Postgres; run files one at a time.
    fileParallelism: false,
    env: {
      // Made-up, test-only values. CI and local runs set DATABASE_URL themselves.
      BETTER_AUTH_SECRET: "test-only-secret-0123456789abcdef0123456789",
      BETTER_AUTH_URL: "http://localhost:3000",
    },
  },
});
