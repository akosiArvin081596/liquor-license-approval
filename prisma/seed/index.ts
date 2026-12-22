// Seeds made-up data for local development. Run: pnpm db:seed (needs DATABASE_URL).
import { prisma } from "../../src/lib/db.ts";
import { seedComptroller } from "./comptroller.ts";
import { seedLicenses } from "./licenses.ts";
import { seedUsers } from "./users.ts";

try {
  await seedUsers(prisma);
  await seedLicenses(prisma);
  await seedComptroller(prisma);
} finally {
  await prisma.$disconnect();
}
