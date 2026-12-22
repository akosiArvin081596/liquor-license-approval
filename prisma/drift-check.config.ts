import { defineConfig } from "prisma/config";

// CI-only config for the migration drift check (docs/plans/D1-staging-deploy.md § 14, L8).
// Prisma 7 takes the shadow database only from a config file; keeping it here means the
// app's prisma.config.ts, and the server, never carry a shadow database URL.
export default defineConfig({
  schema: "schema.prisma",
  migrations: {
    path: "migrations",
  },
  datasource: {
    url: process.env["DATABASE_URL"],
    shadowDatabaseUrl: process.env["SHADOW_DATABASE_URL"],
  },
});
