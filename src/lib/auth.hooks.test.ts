import { afterAll, describe, expect, it } from "vitest";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

import {
  PASSWORD,
  auditRows,
  cookieFrom,
  createUser,
  enrolledUser,
  newEmail,
  post,
  signIn,
  totp,
  withCookies,
} from "../server/users/test-helpers";
import { issueSetPasswordLink } from "../server/users/invites";

// Needs DATABASE_URL pointing at a migrated test database. All users are made up.

function tokenOf(link: string) {
  return new URLSearchParams(new URL(link).hash.slice(1)).get("token") ?? "";
}

afterAll(async () => {
  await prisma.$disconnect();
});

function setsTrustCookie(res: Response) {
  return res.headers.getSetCookie().some((c) => c.includes("trust_device") && !/max-age=0/i.test(c));
}

describe("TOTP is asked on every sign-in: trustDevice is refused (L2)", () => {
  it("verify-totp with trustDevice is refused and sets no trust cookie; without it, it works", async () => {
    const user = await enrolledUser("staff");
    const first = await signIn(user.email);
    expect(((await first.json()) as { twoFactorRedirect?: boolean }).twoFactorRedirect).toBe(true);
    const pending = cookieFrom(first);

    const trusted = await post("/two-factor/verify-totp", { code: totp(user.secret), trustDevice: true }, pending);
    expect(trusted.status).toBe(403);
    expect(setsTrustCookie(trusted)).toBe(false);

    const plain = await post("/two-factor/verify-totp", { code: totp(user.secret) }, pending);
    expect(plain.status).toBe(200);
  });

  it("verify-backup-code with trustDevice is refused and the code stays unspent", async () => {
    const user = await enrolledUser("staff");
    const pending = cookieFrom(await signIn(user.email));
    const [code] = user.backupCodes;

    const trusted = await post("/two-factor/verify-backup-code", { code, trustDevice: true }, pending);
    expect(trusted.status).toBe(403);
    expect(setsTrustCookie(trusted)).toBe(false);

    const plain = await post("/two-factor/verify-backup-code", { code }, pending);
    expect(plain.status).toBe(200);
  });
});

describe("admin endpoint rules", () => {
  it("stop-impersonating works while impersonating a user who has not enrolled TOTP", async () => {
    const admin = await enrolledUser("admin");
    const target = await createUser("staff", "unenrolled");

    const started = await post("/admin/impersonate-user", { userId: target.id }, admin.cookie);
    expect(started.status).toBe(200);
    const impersonating = withCookies(admin.cookie, started);

    const stopped = await post("/admin/stop-impersonating", {}, impersonating);
    expect(stopped.status).toBe(200);
    expect(((await stopped.json()) as { user: { id: string } }).user.id).toBe(admin.id);
  });

  it("other admin endpoints stay refused while impersonating an unenrolled user", async () => {
    const admin = await enrolledUser("admin");
    const target = await createUser("staff", "unenrolled");
    const started = await post("/admin/impersonate-user", { userId: target.id }, admin.cookie);
    const impersonating = withCookies(admin.cookie, started);

    // A guard, not a new rule: the C0 check must still hold on every other admin path.
    const res = await post("/admin/set-role", { userId: target.id, role: "admin" }, impersonating);
    expect(res.status).toBe(403);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: target.id } })).role).toBe("staff");
  });

  it("set-user-password is refused for everyone, and the password stays as it was", async () => {
    const admin = await enrolledUser("admin");
    const target = await createUser("staff");
    const res = await post(
      "/admin/set-user-password",
      { userId: target.id, newPassword: "another-test-only-Password-2!" },
      admin.cookie,
    );
    expect(res.status).toBe(403);
    expect((await signIn(target.email)).status).toBe(200);
    expect(await auditRows(target.id, "user.password_set")).toHaveLength(0);
  });

  it("create-user over HTTP can't set the new user's password", async () => {
    const admin = await enrolledUser("admin");
    for (const body of [
      { email: newEmail("api-password"), name: "API", role: "staff", password: "chosen-test-only-Password-4!" },
      { email: newEmail("api-password"), name: "API", role: "staff", data: { password: "chosen-test-only-Password-4!" } },
    ]) {
      expect((await post("/admin/create-user", body, admin.cookie)).status).toBe(403);
      expect(await prisma.user.count({ where: { email: body.email } })).toBe(0);
    }
  });

  it("update-user may change the name only", async () => {
    const admin = await enrolledUser("admin");
    const target = await enrolledUser("staff");
    for (const data of [
      { twoFactorEnabled: false },
      { role: "admin" },
      { banned: true },
      { email: newEmail("moved") },
      { name: "Renamed", role: "admin" },
    ]) {
      expect((await post("/admin/update-user", { userId: target.id, data }, admin.cookie)).status).toBe(403);
    }
    const after = await prisma.user.findUniqueOrThrow({ where: { id: target.id } });
    expect(after).toMatchObject({ role: "staff", twoFactorEnabled: true, banned: false, email: target.email });
    expect(await auditRows(target.id, "user.updated")).toHaveLength(0);
  });

  it("an admin can't change their own role through the API", async () => {
    const admin = await enrolledUser("admin");
    expect((await post("/admin/set-role", { userId: admin.id, role: "staff" }, admin.cookie)).status).toBe(403);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: admin.id } })).role).toBe("admin");
  });

  it("set-role with userId sent as an array is refused, so the self check can't be skipped", async () => {
    const admin = await enrolledUser("admin");
    const before = (await auditRows(admin.id)).length;
    expect((await post("/admin/set-role", { userId: [admin.id], role: "staff" }, admin.cookie)).status).toBe(400);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: admin.id } })).role).toBe("admin");
    expect(await auditRows(admin.id)).toHaveLength(before);
  });

  it("ban-user with userId sent as an array is refused, and nothing changes", async () => {
    const admin = await enrolledUser("admin");
    const { user } = await auth.api.createUser({ body: { email: newEmail("array-ban"), name: "Invitee", role: "staff" } });
    await prisma.$transaction((tx) => issueSetPasswordLink(tx, user.id));
    const before = (await auditRows(user.id)).length;

    expect((await post("/admin/ban-user", { userId: [user.id] }, admin.cookie)).status).toBe(400);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).banned).toBe(false);
    expect(await prisma.verification.count({ where: { value: user.id } })).toBe(1);
    expect(await auditRows(user.id)).toHaveLength(before);
  });

  it("every other admin write that takes a userId refuses a non-string one", async () => {
    const admin = await enrolledUser("admin");
    const target = await createUser("staff");
    const before = (await auditRows(target.id)).length;
    for (const [path, extra] of [
      ["/admin/unban-user", {}],
      ["/admin/remove-user", {}],
      ["/admin/impersonate-user", {}],
      ["/admin/revoke-user-sessions", {}],
      ["/admin/update-user", { data: { name: "Renamed" } }],
    ] as const) {
      for (const userId of [[target.id], "", 42]) {
        expect((await post(path, { userId, ...extra }, admin.cookie)).status, `${path} ${JSON.stringify(userId)}`).toBe(400);
      }
    }
    expect(await prisma.user.findUniqueOrThrow({ where: { id: target.id } })).toMatchObject({ name: "Test staff" });
    expect(await auditRows(target.id)).toHaveLength(before);
  });

  it("ban-user voids the user's set-password links", async () => {
    const admin = await enrolledUser("admin");
    const { user } = await auth.api.createUser({ body: { email: newEmail("banned-invitee"), name: "Invitee", role: "staff" } });
    const link = await prisma.$transaction((tx) => issueSetPasswordLink(tx, user.id));

    expect((await post("/admin/ban-user", { userId: user.id }, admin.cookie)).status).toBe(200);
    expect(await prisma.verification.count({ where: { value: user.id } })).toBe(0);
    expect((await post("/reset-password", { token: tokenOf(link), newPassword: PASSWORD })).status).toBe(400);
  });
});

describe("a password reset from a link signs the user out everywhere", () => {
  it("a session that exists when the link is used is revoked", async () => {
    const user = await enrolledUser("staff");
    expect(await prisma.session.count({ where: { userId: user.id } })).toBeGreaterThan(0);
    // Issued directly: the admin action already signs the user out when it issues the link.
    const link = await prisma.$transaction((tx) => issueSetPasswordLink(tx, user.id));

    const reset = await post("/reset-password", { token: tokenOf(link), newPassword: "reset-test-only-Password-6!" });
    expect(reset.status).toBe(200);
    expect(await prisma.session.count({ where: { userId: user.id } })).toBe(0);
  });
});

describe("every successful /api/auth/admin/* write leaves one audit row (L1)", () => {
  function expectClean(rows: { data: unknown }[]) {
    const text = JSON.stringify(rows);
    expect(text).not.toContain(PASSWORD);
    expect(text.toLowerCase()).not.toContain("password\"");
    expect(text).not.toMatch(/token|https?:\/\//i);
  }

  it("create-user, set-role, update-user, ban-user and unban-user", async () => {
    const admin = await enrolledUser("admin");
    const email = newEmail("api-created");

    const created = await post("/admin/create-user", { email, name: "API", role: "staff" }, admin.cookie);
    expect(created.status).toBe(200);
    const { user } = (await created.json()) as { user: { id: string } };
    expect(await prisma.account.count({ where: { userId: user.id } })).toBe(0);

    expect((await post("/admin/set-role", { userId: user.id, role: "admin" }, admin.cookie)).status).toBe(200);
    expect(
      (await post("/admin/update-user", { userId: user.id, data: { name: "Renamed" } }, admin.cookie)).status,
    ).toBe(200);
    expect((await post("/admin/ban-user", { userId: user.id }, admin.cookie)).status).toBe(200);
    expect((await post("/admin/unban-user", { userId: user.id }, admin.cookie)).status).toBe(200);

    const rows = await auditRows(user.id);
    expect(rows.map((r) => r.action)).toEqual([
      "user.created",
      "user.role_changed",
      "user.updated",
      "user.deactivated",
      "user.reactivated",
    ]);
    expect(rows.every((r) => r.actorId === admin.id)).toBe(true);
    expect(rows[0].data).toEqual({ via: "api", role: "staff" });
    expect(rows[1].data).toEqual({ via: "api", role: "admin" });
    expect(rows[2].data).toEqual({ via: "api", fields: ["name"] });
    expectClean(rows);
  });

  it("revoke-user-session, revoke-user-sessions and remove-user", async () => {
    const admin = await enrolledUser("admin");
    const target = await createUser("staff");
    expect((await signIn(target.email)).status).toBe(200);
    const { token } = await prisma.session.findFirstOrThrow({ where: { userId: target.id } });

    expect((await post("/admin/revoke-user-session", { sessionToken: token }, admin.cookie)).status).toBe(200);
    expect((await post("/admin/revoke-user-sessions", { userId: target.id }, admin.cookie)).status).toBe(200);
    expect((await post("/admin/remove-user", { userId: target.id }, admin.cookie)).status).toBe(200);

    // The first row is the server-side create in the test setup.
    const rows = (await auditRows(target.id)).slice(1);
    expect(rows.map((r) => r.action)).toEqual(["user.sessions_revoked", "user.sessions_revoked", "user.removed"]);
    expect(rows.every((r) => r.actorId === admin.id)).toBe(true);
    expectClean(rows);
  });

  it("impersonate-user and stop-impersonating", async () => {
    const admin = await enrolledUser("admin");
    const target = await createUser("staff");
    const started = await post("/admin/impersonate-user", { userId: target.id }, admin.cookie);
    expect(started.status).toBe(200);
    const stopped = await post("/admin/stop-impersonating", {}, withCookies(admin.cookie, started));
    expect(stopped.status).toBe(200);

    const rows = (await auditRows(target.id)).slice(1);
    expect(rows.map((r) => r.action)).toEqual(["user.impersonation_started", "user.impersonation_stopped"]);
    expect(rows.every((r) => r.actorId === admin.id)).toBe(true);
  });

  it("a server-side create with no session is recorded with no actor", async () => {
    const { user } = await auth.api.createUser({
      body: { email: newEmail("server-created"), password: PASSWORD, name: "Server", role: "staff" },
    });
    const rows = await auditRows(user.id, "user.created");
    expect(rows).toHaveLength(1);
    expect(rows[0].actorId).toBeNull();
  });

  it("a failed or refused write leaves no row", async () => {
    const admin = await enrolledUser("admin");
    const staff = await enrolledUser("staff");
    const target = await createUser("staff");

    expect((await post("/admin/set-role", { userId: target.id, role: "nope" }, admin.cookie)).status).toBe(400);
    expect((await post("/admin/ban-user", { userId: target.id }, staff.cookie)).status).toBe(403);
    expect((await post("/admin/ban-user", { userId: admin.id }, admin.cookie)).status).toBe(400);

    expect(await auditRows(target.id)).toHaveLength(1);
    expect((await auditRows(target.id))[0].action).toBe("user.created");
    expect(await auditRows(admin.id, "user.deactivated")).toHaveLength(0);
  });
});
