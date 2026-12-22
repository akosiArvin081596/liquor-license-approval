import { z } from "zod";

import { writeAudit } from "../../lib/audit.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { issueSetPasswordLink, newId } from "./invites.ts";

// The logic of prisma/seed/first-admin.ts. The first admin gets a set-password link like
// any invitee; nobody types a password for them (decision 2026-12-22, item 6).

const inputSchema = z.object({
  email: z.email().transform((email) => email.toLowerCase()),
  name: z.string().trim().min(1).max(100),
});

export type FirstAdminResult =
  | { outcome: "created"; link: string }
  | { outcome: "new_link"; link: string }
  | { outcome: "audit_row_repaired" }
  | { outcome: "nothing_to_do" };

/** The link may only go into a pipe (to pbcopy), never to a terminal or a transcript. */
export function linkOutputAllowed(stdout: { isTTY?: boolean }): boolean {
  return stdout.isTTY !== true;
}

export async function ensureFirstAdmin(
  db: PrismaClient,
  rawInput: { email?: string; name?: string },
  options: { newLink: boolean },
): Promise<FirstAdminResult> {
  const input = inputSchema.parse(rawInput);
  const firstAdmin = await db.user.findFirst({ where: { role: "admin" }, orderBy: { createdAt: "asc" } });

  if (!firstAdmin) {
    if (options.newLink) throw new Error("There is no admin yet; run without --new-link");
    const link = await db.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { id: await newId("user"), email: input.email, name: input.name, role: "admin", emailVerified: false },
      });
      await writeAudit(tx, { actorId: null, action: "user.first_admin_created", entityType: "user", entityId: user.id });
      return issueSetPasswordLink(tx, user.id);
    });
    return { outcome: "created", link };
  }

  if (options.newLink) {
    if (firstAdmin.email !== input.email) throw new Error("FIRST_ADMIN_EMAIL is not the first admin's email");
    const hasPassword = await db.account.count({ where: { userId: firstAdmin.id, providerId: "credential" } });
    if (hasPassword > 0) throw new Error("The first admin has already set a password; another admin issues links");
    const link = await db.$transaction(async (tx) => {
      const issued = await issueSetPasswordLink(tx, firstAdmin.id);
      await writeAudit(tx, {
        actorId: null,
        action: "user.set_password_link_issued",
        entityType: "user",
        entityId: firstAdmin.id,
        data: { via: "first-admin script" },
      });
      return issued;
    });
    return { outcome: "new_link", link };
  }

  const recorded = await db.auditLog.count({ where: { action: "user.first_admin_created" } });
  if (recorded > 0) return { outcome: "nothing_to_do" };
  // An earlier run created the admin but not its audit row: write only that row.
  await writeAudit(db, {
    actorId: null,
    action: "user.first_admin_created",
    entityType: "user",
    entityId: firstAdmin.id,
  });
  return { outcome: "audit_row_repaired" };
}
