import { randomUUID } from "node:crypto";

import { afterAll, describe, expect, it } from "vitest";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

import { secretFromTotpUri, totp } from "../../test/totp";

// Needs DATABASE_URL pointing at a migrated test database. All users are made up.
const BASE = "http://localhost:3000/api/auth";
const PASSWORD = "test-only-Password-1!";

afterAll(async () => {
  await prisma.$disconnect();
});

function post(path: string, body: unknown, cookie?: string) {
  return auth.handler(
    new Request(`${BASE}${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    }),
  );
}

function cookieFrom(res: Response): string {
  return res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
}

async function newAdminSession() {
  const email = `admin-${randomUUID()}@example.test`;
  const { user } = await auth.api.createUser({
    body: { email, password: PASSWORD, name: "Test admin", role: "admin" },
  });
  const res = await post("/sign-in/email", { email, password: PASSWORD });
  expect(res.status).toBe(200);
  return { id: user.id, cookie: cookieFrom(res) };
}

async function enroll(cookie: string): Promise<{ cookie: string; secret: string }> {
  const enabled = await post("/two-factor/enable", { password: PASSWORD }, cookie);
  expect(enabled.status).toBe(200);
  const { totpURI } = (await enabled.json()) as { totpURI: string };
  const secret = secretFromTotpUri(totpURI);
  const verified = await post("/two-factor/verify-totp", { code: totp(secret) }, cookie);
  expect(verified.status).toBe(200);
  return { cookie: cookieFrom(verified) || cookie, secret };
}

describe("an admin who has not enrolled TOTP cannot use admin endpoints", () => {
  it("create-user is refused and creates no user", async () => {
    const admin = await newAdminSession();
    const email = `made-by-unenrolled-${randomUUID()}@example.test`;
    const res = await post(
      "/admin/create-user",
      { email, password: PASSWORD, name: "N", role: "staff" },
      admin.cookie,
    );
    expect(res.status).toBe(403);
    expect(await prisma.user.count({ where: { email } })).toBe(0);
  });

  it("set-role is refused", async () => {
    const admin = await newAdminSession();
    const res = await post("/admin/set-role", { userId: admin.id, role: "staff" }, admin.cookie);
    expect(res.status).toBe(403);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: admin.id } })).role).toBe("admin");
  });

  it("after enrolling, the same admin can create a user", async () => {
    const admin = await newAdminSession();
    const { cookie } = await enroll(admin.cookie);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: admin.id } })).twoFactorEnabled).toBe(true);
    const email = `made-by-enrolled-${randomUUID()}@example.test`;
    const res = await post("/admin/create-user", { email, password: PASSWORD, name: "N", role: "staff" }, cookie);
    expect(res.status).toBe(200);
    expect(await prisma.user.count({ where: { email } })).toBe(1);
  });
});

describe("two-factor cannot be switched off by the user", () => {
  it("disable is refused and the user stays enrolled", async () => {
    const admin = await newAdminSession();
    const { cookie } = await enroll(admin.cookie);
    const res = await post("/two-factor/disable", { password: PASSWORD }, cookie);
    expect(res.status).toBe(403);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: admin.id } })).twoFactorEnabled).toBe(true);
  });
});
