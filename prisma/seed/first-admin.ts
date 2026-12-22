// Creates the first admin in an environment, by hand, once. Never by sign-up.
// Run: FIRST_ADMIN_EMAIL=... FIRST_ADMIN_NAME=... FIRST_ADMIN_PASSWORD=... pnpm db:first-admin
// The admin enrolls TOTP at first sign-in. The password is never printed.
import { auth } from "../../src/lib/auth.ts";
import { prisma } from "../../src/lib/db.ts";

const email = process.env.FIRST_ADMIN_EMAIL;
const name = process.env.FIRST_ADMIN_NAME;
const password = process.env.FIRST_ADMIN_PASSWORD;

try {
  if (!email || !name || !password) {
    throw new Error("Set FIRST_ADMIN_EMAIL, FIRST_ADMIN_NAME and FIRST_ADMIN_PASSWORD");
  }
  const existing = await prisma.user.count({ where: { role: "admin" } });
  if (existing > 0) {
    console.log("An admin already exists; nothing to do.");
  } else {
    const { user } = await auth.api.createUser({ body: { email, name, password, role: "admin" } });
    await prisma.auditLog.create({
      data: { actorId: null, action: "user.first_admin_created", entityType: "user", entityId: user.id },
    });
    console.log(`Created admin ${user.email}.`);
  }
} finally {
  await prisma.$disconnect();
}
