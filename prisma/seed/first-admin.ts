// Creates the first admin in an environment, by hand, once. Never by sign-up, and with no
// password: the admin gets a single-use set-password link (24 h), then enrolls TOTP.
//
//   FIRST_ADMIN_EMAIL=... FIRST_ADMIN_NAME=... pnpm -s db:first-admin | pbcopy
//
// Needs DATABASE_URL and BETTER_AUTH_URL. Stdout carries the link and nothing else, and the
// script refuses to run when stdout is a terminal, so the link only ever goes into a pipe.
// A re-run creates nothing; if the admin exists but its audit row is missing, it writes
// only that row. `--new-link` replaces the first admin's link while no password is set.
import { prisma } from "../../src/lib/db.ts";
import { ensureFirstAdmin, linkOutputAllowed } from "../../src/server/users/first-admin.ts";

const MESSAGES = {
  created: "Created the first admin. The set-password link went to stdout.",
  new_link: "Replaced the first admin's set-password link. The new link went to stdout.",
  audit_row_repaired: "An admin exists; wrote its missing first-admin audit row.",
  nothing_to_do: "An admin already exists; nothing to do.",
} as const;

try {
  if (!linkOutputAllowed(process.stdout)) {
    throw new Error("Refusing to print a set-password link to a terminal; pipe stdout (e.g. to pbcopy)");
  }
  const result = await ensureFirstAdmin(
    prisma,
    { email: process.env.FIRST_ADMIN_EMAIL, name: process.env.FIRST_ADMIN_NAME },
    { newLink: process.argv.includes("--new-link") },
  );
  if ("link" in result) process.stdout.write(`${result.link}\n`);
  console.error(MESSAGES[result.outcome]);
} catch (error) {
  console.error(error instanceof Error ? error.message : "first-admin failed");
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
