import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

import {
  changeRoleAction,
  deactivateUserAction,
  inviteUserAction,
  issueNewLinkAction,
  reactivateUserAction,
  resetTwoFactorAction,
} from "./actions";
import { changeRole, deactivateUser, inviteUser } from "./admin-users";
import { checkSetPasswordLinkAction } from "./set-password-actions";
import { PASSWORD, auditRows, cookieFrom, createUser, enroll, enrolledUser, newEmail, post, signIn } from "./test-helpers";

// Needs DATABASE_URL pointing at a migrated test database. All users are made up.
// The Server Actions read the session through src/lib/session.ts, which needs a Next
// request; the tests stand in a session for a real user row instead.

const session = vi.hoisted(() => ({ current: null as null | { user: Record<string, unknown> } }));
vi.mock("@/lib/session", () => ({ getSession: async () => session.current }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

// Lets one test make the audit insert fail, to prove the change rolls back with it.
const auditFault = vi.hoisted(() => ({ fail: false }));
vi.mock("@/lib/audit", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/audit")>();
  return {
    ...real,
    writeAudit: async (...args: Parameters<typeof real.writeAudit>) => {
      if (auditFault.fail) throw new Error("audit insert failed");
      return real.writeAudit(...args);
    },
  };
});

const NEW_PASSWORD = "invitee-test-only-Password-3!";

type Actor = { id: string; role: string; twoFactorEnabled?: boolean; banned?: boolean };
function actAs(user: Actor | null) {
  session.current = user
    ? { user: { name: "Test", twoFactorEnabled: true, banned: false, ...user } }
    : null;
}

async function newAdmin() {
  const admin = await createUser("admin");
  await prisma.user.update({ where: { id: admin.id }, data: { twoFactorEnabled: true } });
  return { ...admin, role: "admin" };
}

function tokenOf(link: string) {
  const url = new URL(link);
  expect(url.pathname).toBe("/sign-in/set-password");
  expect(url.search).toBe("");
  const token = new URLSearchParams(url.hash.slice(1)).get("token");
  expect(token).toBeTruthy();
  return token as string;
}

function setPassword(token: string, newPassword = NEW_PASSWORD) {
  return post("/reset-password", { token, newPassword });
}

async function invite(role: "admin" | "staff" = "staff") {
  const email = newEmail("invitee");
  const result = await inviteUserAction({ name: "Invitee", email, role });
  if (!result.ok) throw new Error(result.error);
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  return { id: user.id, email, link: result.link };
}

beforeEach(() => actAs(null));
afterAll(async () => {
  await prisma.$disconnect();
});

describe("invites by single-use link", () => {
  it("link tokens are stored hashed (Arvin, Q6)", () => {
    expect(auth.options.verification?.storeIdentifier).toBe("hashed");
  });

  it("creates the user with no password and a link that works once", async () => {
    const admin = await newAdmin();
    actAs(admin);
    const invited = await invite();
    const token = tokenOf(invited.link);

    const user = await prisma.user.findUniqueOrThrow({ where: { id: invited.id }, include: { accounts: true } });
    expect(user.role).toBe("staff");
    expect(user.accounts).toHaveLength(0);
    const rows = await prisma.verification.findMany({ where: { value: invited.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0].identifier).not.toContain(token);
    expect(rows[0].identifier.startsWith("reset-password:")).toBe(false);
    expect(rows[0].expiresAt.getTime() - Date.now()).toBeGreaterThan(23.9 * 3600 * 1000);
    expect(rows[0].expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(24 * 3600 * 1000);

    expect((await setPassword(token)).status).toBe(200);
    expect((await signIn(invited.email, NEW_PASSWORD)).status).toBe(200);
    expect((await setPassword(token, "second-test-only-Password-4!")).status).toBe(400);
    expect((await signIn(invited.email, "second-test-only-Password-4!")).status).toBe(401);
  });

  it("an expired link fails", async () => {
    actAs(await newAdmin());
    const invited = await invite();
    await prisma.verification.updateMany({ where: { value: invited.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await setPassword(tokenOf(invited.link))).status).toBe(400);
  });

  it("a new link voids the old one and signs the user out", async () => {
    actAs(await newAdmin());
    const invited = await invite();
    const fresh = await issueNewLinkAction(invited.id);
    if (!fresh.ok) throw new Error(fresh.error);
    expect((await setPassword(tokenOf(invited.link))).status).toBe(400);
    expect((await setPassword(tokenOf(fresh.link))).status).toBe(200);

    expect((await signIn(invited.email, NEW_PASSWORD)).status).toBe(200);
    expect(await prisma.session.count({ where: { userId: invited.id } })).toBe(1);
    const again = await issueNewLinkAction(invited.id);
    expect(again.ok).toBe(true);
    expect(await prisma.session.count({ where: { userId: invited.id } })).toBe(0);
  });

  it("the set-password page check gives one answer for used, expired and unknown links", async () => {
    actAs(await newAdmin());
    const used = await invite();
    const expired = await invite();
    const fresh = await invite();
    expect(await checkSetPasswordLinkAction(tokenOf(fresh.link))).toEqual({ valid: true });

    expect((await setPassword(tokenOf(used.link))).status).toBe(200);
    await prisma.verification.updateMany({ where: { value: expired.id }, data: { expiresAt: new Date(Date.now() - 1000) } });

    for (const token of [tokenOf(used.link), tokenOf(expired.link), "unknown-token", "", 42]) {
      expect(await checkSetPasswordLinkAction(token)).toEqual({ valid: false });
    }
  });

  it("refuses a duplicate email, whatever its case", async () => {
    actAs(await newAdmin());
    const invited = await invite();
    const again = await inviteUserAction({ name: "Again", email: invited.email.toUpperCase(), role: "staff" });
    expect(again.ok).toBe(false);
    expect(await prisma.user.count({ where: { email: invited.email } })).toBe(1);
  });
});

describe("only an enrolled admin may use the admin actions", () => {
  const refusals = [
    { who: "a staff user", role: "staff", twoFactorEnabled: true },
    { who: "an admin without TOTP", role: "admin", twoFactorEnabled: false },
    { who: "a deactivated admin", role: "admin", twoFactorEnabled: true, banned: true },
  ];

  for (const actor of refusals) {
    it(`${actor.who} is refused for every action and nothing changes`, async () => {
      const real = await createUser(actor.role as "admin" | "staff");
      const target = await enrolledUser("staff");
      actAs({ ...actor, id: real.id });
      const email = newEmail("refused");

      const results = [
        await inviteUserAction({ name: "Nope", email, role: "admin" }),
        await issueNewLinkAction(target.id),
        await changeRoleAction(target.id, "admin"),
        await deactivateUserAction(target.id),
        await reactivateUserAction(target.id),
        await resetTwoFactorAction(target.id),
      ];
      for (const result of results) {
        expect(result).toEqual({ ok: false, error: expect.any(String) });
        expect(result).not.toHaveProperty("link");
      }

      expect(await prisma.user.count({ where: { email } })).toBe(0);
      const after = await prisma.user.findUniqueOrThrow({ where: { id: target.id }, include: { twoFactors: true } });
      expect(after.role).toBe("staff");
      expect(after.banned).toBe(false);
      expect(after.twoFactorEnabled).toBe(true);
      expect(after.twoFactors).toHaveLength(1);
      expect(await prisma.session.count({ where: { userId: target.id } })).toBeGreaterThan(0);
      expect(await prisma.auditLog.count({ where: { actorId: real.id } })).toBe(0);
    });
  }

  it("with no session every action is refused", async () => {
    const target = await createUser("staff");
    actAs(null);
    expect((await changeRoleAction(target.id, "admin")).ok).toBe(false);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: target.id } })).role).toBe("staff");
  });
});

describe("admin actions", () => {
  it("change role, deactivate, reactivate and reset 2FA each write one audit row", async () => {
    const admin = await newAdmin();
    actAs(admin);
    const target = await enrolledUser("staff");

    expect(await changeRoleAction(target.id, "admin")).toEqual({ ok: true });
    expect(await deactivateUserAction(target.id)).toEqual({ ok: true });
    expect(await reactivateUserAction(target.id)).toEqual({ ok: true });
    expect(await resetTwoFactorAction(target.id)).toEqual({ ok: true });

    const rows = await auditRows(target.id);
    const mine = rows.filter((r) => r.actorId === admin.id);
    expect(mine.map((r) => r.action)).toEqual([
      "user.role_changed",
      "user.deactivated",
      "user.reactivated",
      "user.two_factor_reset",
    ]);
    expect(mine[0].data).toEqual({ via: "ui", from: "staff", to: "admin" });
    expect(JSON.stringify(mine)).not.toContain(target.email);
  });

  it("an invite and a new link are audited without the link, token or email", async () => {
    const admin = await newAdmin();
    actAs(admin);
    const invited = await invite("admin");
    const fresh = await issueNewLinkAction(invited.id);
    if (!fresh.ok) throw new Error(fresh.error);

    const rows = await auditRows(invited.id);
    expect(rows.map((r) => r.action)).toEqual(["user.invited", "user.set_password_link_issued"]);
    expect(rows.every((r) => r.actorId === admin.id)).toBe(true);
    expect(rows[0].data).toEqual({ via: "ui", role: "admin" });
    const text = JSON.stringify(rows);
    for (const secret of [tokenOf(invited.link), tokenOf(fresh.link), invited.email, "http"]) {
      expect(text).not.toContain(secret);
    }
  });

  it("a deactivated user is signed out and can't sign in; reactivating restores sign-in", async () => {
    actAs(await newAdmin());
    const target = await createUser("staff");
    expect((await signIn(target.email)).status).toBe(200);

    expect(await deactivateUserAction(target.id)).toEqual({ ok: true });
    expect(await prisma.session.count({ where: { userId: target.id } })).toBe(0);
    const refused = await signIn(target.email);
    expect(refused.status).toBe(403);
    expect(((await refused.json()) as { code?: string }).code).toBe("BANNED_USER");

    expect(await reactivateUserAction(target.id)).toEqual({ ok: true });
    expect((await signIn(target.email)).status).toBe(200);
  });

  it("deactivating voids the user's outstanding links", async () => {
    actAs(await newAdmin());
    const invited = await invite();
    expect(await deactivateUserAction(invited.id)).toEqual({ ok: true });
    expect((await setPassword(tokenOf(invited.link))).status).toBe(400);
  });

  it("a 2FA reset forces re-enrollment, and enrollment then succeeds", async () => {
    actAs(await newAdmin());
    const target = await enrolledUser("staff");
    expect(await resetTwoFactorAction(target.id)).toEqual({ ok: true });

    const after = await prisma.user.findUniqueOrThrow({ where: { id: target.id }, include: { twoFactors: true } });
    expect(after.twoFactorEnabled).toBe(false);
    expect(after.twoFactors).toHaveLength(0);
    expect(await prisma.session.count({ where: { userId: target.id } })).toBe(0);

    const res = await signIn(target.email);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { twoFactorRedirect?: boolean }).twoFactorRedirect).toBeUndefined();
    const { cookie } = await enroll(cookieFrom(res));
    expect(cookie).not.toBe("");
    expect((await prisma.user.findUniqueOrThrow({ where: { id: target.id } })).twoFactorEnabled).toBe(true);
  });

  it("an admin can't change, deactivate, reset or re-link themselves", async () => {
    const admin = await newAdmin();
    actAs(admin);
    for (const result of [
      await changeRoleAction(admin.id, "staff"),
      await deactivateUserAction(admin.id),
      await resetTwoFactorAction(admin.id),
      await issueNewLinkAction(admin.id),
    ]) {
      expect(result.ok).toBe(false);
    }
    const after = await prisma.user.findUniqueOrThrow({ where: { id: admin.id } });
    expect(after.role).toBe("admin");
    expect(after.banned).toBe(false);
  });

  it("an unknown user or role is refused", async () => {
    actAs(await newAdmin());
    const target = await createUser("staff");
    expect((await changeRoleAction("no-such-user", "admin")).ok).toBe(false);
    expect((await changeRoleAction(target.id, "owner")).ok).toBe(false);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: target.id } })).role).toBe("staff");
  });

  it("the change and its audit row commit together: a failed audit insert rolls the change back", async () => {
    const admin = await newAdmin();
    const target = await createUser("staff");
    auditFault.fail = true;
    try {
      await expect(deactivateUser(admin, target.id)).rejects.toThrow("audit insert failed");
    } finally {
      auditFault.fail = false;
    }
    expect((await prisma.user.findUniqueOrThrow({ where: { id: target.id } })).banned).toBe(false);
  });

  it("an actor who is no longer an active, enrolled admin is refused inside the transaction", async () => {
    const target = await createUser("staff");
    for (const change of [{ role: "staff" }, { banned: true }, { twoFactorEnabled: false }]) {
      const admin = await newAdmin();
      await prisma.user.update({ where: { id: admin.id }, data: change });
      await expect(deactivateUser(admin, target.id)).rejects.toMatchObject({ code: "not_admin" });
      await expect(changeRole(admin, target.id, "admin")).rejects.toMatchObject({ code: "not_admin" });
      await expect(inviteUser(admin, { name: "Invitee", email: newEmail("late"), role: "staff" })).rejects.toMatchObject({
        code: "not_admin",
      });
    }
    expect(await prisma.user.findUniqueOrThrow({ where: { id: target.id } })).toMatchObject({ role: "staff", banned: false });
  });

  it("two admins demoting or deactivating each other at once leave one admin standing", async () => {
    for (const act of [
      (actor: { id: string }, target: string) => changeRole(actor, target, "staff"),
      (actor: { id: string }, target: string) => deactivateUser(actor, target),
    ]) {
      const [a, b] = [await newAdmin(), await newAdmin()];
      const results = await Promise.allSettled([act(a, b.id), act(b, a.id)]);
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      const users = await prisma.user.findMany({ where: { id: { in: [a.id, b.id] } } });
      expect(users.filter((u) => u.role === "admin" && u.banned !== true)).toHaveLength(1);
    }
  });

  it("an invitee's password must meet the minimum length", async () => {
    actAs(await newAdmin());
    const invited = await invite();
    expect((await setPassword(tokenOf(invited.link), "short")).status).toBe(400);
    expect((await setPassword(tokenOf(invited.link))).status).toBe(200);
    expect(PASSWORD).not.toBe(NEW_PASSWORD);
  });
});
