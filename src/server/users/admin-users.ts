import { writeAudit } from "../../lib/audit.ts";
import { prisma, type Prisma } from "../../lib/db.ts";
import type { Role } from "../../lib/domain.ts";
import { issueSetPasswordLink, newId } from "./invites.ts";
import { revokeSetPasswordLinks } from "./link-revoke.ts";
import type { InviteInput } from "./schemas.ts";

// Account management for admins. Each write and its audit row run in one transaction, so
// they commit or roll back together. Callers check the role first (actions.ts); these
// functions only know who is acting. Audit data never holds links, tokens or emails.

export type Actor = { id: string };

export type UserActionErrorCode = "not_admin" | "not_found" | "self" | "email_taken" | "deactivated";

const MESSAGES: Record<UserActionErrorCode, string> = {
  not_admin: "You no longer have admin access.",
  not_found: "That user no longer exists.",
  self: "You can't do that to your own account. Ask another admin.",
  email_taken: "A user with that email already exists.",
  deactivated: "Reactivate this user first.",
};

export class UserActionError extends Error {
  readonly code: UserActionErrorCode;

  constructor(code: UserActionErrorCode) {
    super(MESSAGES[code]);
    this.name = "UserActionError";
    this.code = code;
  }
}

export type UserRow = {
  id: string;
  name: string;
  email: string;
  role: string | null;
  twoFactorEnabled: boolean;
  active: boolean;
  passwordSet: boolean;
  createdAt: Date;
};

export async function listUsers(): Promise<UserRow[]> {
  const users = await prisma.user.findMany({
    orderBy: [{ name: "asc" }, { email: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      twoFactorEnabled: true,
      banned: true,
      createdAt: true,
      accounts: { where: { providerId: "credential" }, select: { id: true } },
    },
  });
  return users.map(({ accounts, banned, twoFactorEnabled, ...user }) => ({
    ...user,
    twoFactorEnabled: twoFactorEnabled === true,
    active: banned !== true,
    passwordSet: accounts.length > 0,
  }));
}

type LockedUser = { id: string; role: string | null; banned: boolean | null; twoFactorEnabled: boolean | null };

/**
 * Locks the actor's row (and the target's) until the transaction ends, then checks the actor
 * is still an active, enrolled admin. Two admins acting on each other at once then run one
 * after the other, so the second sees the first's change and can't remove the last admin.
 * Rows are locked in id order, so the two never deadlock.
 */
async function lockUsers(tx: Prisma.TransactionClient, actor: Actor, targetId?: string) {
  const ids = targetId ? [actor.id, targetId] : [actor.id];
  const rows = await tx.$queryRaw<LockedUser[]>`
    SELECT id, role, banned, "twoFactorEnabled" FROM "user"
    WHERE id = ANY(${ids}) ORDER BY id FOR UPDATE`;
  const me = rows.find((row) => row.id === actor.id);
  if (!me || me.role !== "admin" || me.banned === true || me.twoFactorEnabled !== true) {
    throw new UserActionError("not_admin");
  }
  return rows.find((row) => row.id === targetId);
}

async function findTarget(tx: Prisma.TransactionClient, actor: Actor, userId: string) {
  if (userId === actor.id) throw new UserActionError("self");
  const user = await lockUsers(tx, actor, userId);
  if (!user) throw new UserActionError("not_found");
  return user;
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002";
}

/** Creates the user with no password and returns their set-password link. */
export async function inviteUser(actor: Actor, input: InviteInput): Promise<{ userId: string; link: string }> {
  try {
    return await prisma.$transaction(async (tx) => {
      await lockUsers(tx, actor);
      if (await tx.user.findUnique({ where: { email: input.email }, select: { id: true } })) {
        throw new UserActionError("email_taken");
      }
      const user = await tx.user.create({
        data: { id: await newId("user"), name: input.name, email: input.email, role: input.role, emailVerified: false },
      });
      const link = await issueSetPasswordLink(tx, user.id);
      await writeAudit(tx, {
        actorId: actor.id,
        action: "user.invited",
        entityType: "user",
        entityId: user.id,
        data: { via: "ui", role: input.role },
      });
      return { userId: user.id, link };
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new UserActionError("email_taken");
    throw error;
  }
}

/** A fresh link for an expired invite or a forgotten password. Signs the user out everywhere. */
export async function issueNewLink(actor: Actor, userId: string): Promise<{ link: string }> {
  return prisma.$transaction(async (tx) => {
    const user = await findTarget(tx, actor, userId);
    if (user.banned) throw new UserActionError("deactivated");
    await tx.session.deleteMany({ where: { userId } });
    const link = await issueSetPasswordLink(tx, userId);
    await writeAudit(tx, {
      actorId: actor.id,
      action: "user.set_password_link_issued",
      entityType: "user",
      entityId: userId,
      data: { via: "ui" },
    });
    return { link };
  });
}

export async function changeRole(actor: Actor, userId: string, role: Role): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const user = await findTarget(tx, actor, userId);
    if (user.role === role) return;
    await tx.user.update({ where: { id: userId }, data: { role } });
    await writeAudit(tx, {
      actorId: actor.id,
      action: "user.role_changed",
      entityType: "user",
      entityId: userId,
      data: { via: "ui", from: user.role, to: role },
    });
  });
}

/** Better Auth's ban, done here so the audit row shares the transaction. */
export async function deactivateUser(actor: Actor, userId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await findTarget(tx, actor, userId);
    await tx.user.update({
      where: { id: userId },
      data: { banned: true, banReason: "Deactivated by an admin", banExpires: null },
    });
    await tx.session.deleteMany({ where: { userId } });
    await revokeSetPasswordLinks(tx, userId);
    await writeAudit(tx, {
      actorId: actor.id,
      action: "user.deactivated",
      entityType: "user",
      entityId: userId,
      data: { via: "ui" },
    });
  });
}

export async function reactivateUser(actor: Actor, userId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const user = await findTarget(tx, actor, userId);
    if (user.banned !== true) return;
    await tx.user.update({ where: { id: userId }, data: { banned: false, banReason: null, banExpires: null } });
    await writeAudit(tx, {
      actorId: actor.id,
      action: "user.reactivated",
      entityType: "user",
      entityId: userId,
      data: { via: "ui" },
    });
  });
}

/**
 * Clears the user's TOTP so they enroll again at their next sign-in. The twoFactor row
 * goes too: Better Auth refuses to enable a second one.
 */
export async function resetTwoFactor(actor: Actor, userId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await findTarget(tx, actor, userId);
    await tx.twoFactor.deleteMany({ where: { userId } });
    await tx.user.update({ where: { id: userId }, data: { twoFactorEnabled: false } });
    await tx.session.deleteMany({ where: { userId } });
    await writeAudit(tx, {
      actorId: actor.id,
      action: "user.two_factor_reset",
      entityType: "user",
      entityId: userId,
      data: { via: "ui" },
    });
  });
}
