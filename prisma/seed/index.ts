// Seeds made-up data for local development. Run: pnpm db:seed (needs DATABASE_URL).
import { prisma } from "../../src/lib/db.ts";
import { seedApplications } from "./applications.ts";
import { seedDeadlines } from "./deadlines.ts";
import { seedDocuments } from "./documents.ts";
import { seedUsers } from "./users.ts";

try {
  await seedUsers(prisma);
  await seedApplications(prisma);
  await seedDocuments(prisma);
  await seedDeadlines(prisma);
} finally {
  await prisma.$disconnect();
}
