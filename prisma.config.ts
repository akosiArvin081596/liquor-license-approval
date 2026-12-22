import { existsSync } from "node:fs";
import { defineConfig } from "prisma/config";

// Node's built-in loader stands in for dotenv; CI sets env vars directly.
if (existsSync(".env")) process.loadEnvFile(".env");

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "node prisma/seed/index.ts",
  },
  datasource: {
    url: process.env["DATABASE_URL"],
  },
});
