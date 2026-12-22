import { randomUUID } from "node:crypto";

import { afterAll, describe, expect, it } from "vitest";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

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

async function makeUser(role: "admin" | "staff") {
  const email = `${role}-${randomUUID()}@example.test`;
  const { user } = await auth.api.createUser({
    body: { email, password: PASSWORD, name: `Test ${role}`, role },
  });
  return { id: user.id, email };
}

async function signIn(email: string) {
  const res = await post("/sign-in/email", { email, password: PASSWORD });
  expect(res.status).toBe(200);
  return cookieFrom(res);
}

describe("public sign-up is off", () => {
  it("POST /sign-up/email is refused and creates no user", async () => {
    const email = `walk-in-${randomUUID()}@example.test`;
    const res = await post("/sign-up/email", { email, password: PASSWORD, name: "Walk In" });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(await prisma.user.count({ where: { email } })).toBe(0);
  });

  it("sign-up cannot smuggle a role either", async () => {
    const email = `walk-in-${randomUUID()}@example.test`;
    const res = await post("/sign-up/email", { email, password: PASSWORD, name: "X", role: "admin" });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(await prisma.user.count({ where: { email } })).toBe(0);
  });
});

describe("a client cannot set its own role", () => {
  it("update-user ignores or refuses role, and the role stays staff", async () => {
    const u = await makeUser("staff");
    const cookie = await signIn(u.email);
    await post("/update-user", { name: "Renamed", role: "admin" }, cookie);
    const row = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(row.role).toBe("staff");
  });

  it("staff cannot call the admin set-role endpoint", async () => {
    const u = await makeUser("staff");
    const cookie = await signIn(u.email);
    const res = await post("/admin/set-role", { userId: u.id, role: "admin" }, cookie);
    expect([401, 403]).toContain(res.status);
    const row = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(row.role).toBe("staff");
  });

  it("staff cannot create users", async () => {
    const u = await makeUser("staff");
    const cookie = await signIn(u.email);
    const email = `made-by-staff-${randomUUID()}@example.test`;
    const res = await post("/admin/create-user", { email, password: PASSWORD, name: "N", role: "admin" }, cookie);
    expect([401, 403]).toContain(res.status);
    expect(await prisma.user.count({ where: { email } })).toBe(0);
  });

  it("an unknown role cannot be assigned, even server-side", async () => {
    await expect(
      auth.api.createUser({
        body: { email: `bad-${randomUUID()}@example.test`, password: PASSWORD, name: "Bad", role: "owner" as "admin" },
      }),
    ).rejects.toThrow();
  });

  it("the dropped counsel role cannot be assigned", async () => {
    const email = `counsel-${randomUUID()}@example.test`;
    await expect(
      auth.api.createUser({
        body: { email, password: PASSWORD, name: "Counsel", role: "counsel" as "admin" },
      }),
    ).rejects.toThrow();
    expect(await prisma.user.count({ where: { email } })).toBe(0);
  });

  it("a user created without a role gets staff", async () => {
    const email = `no-role-${randomUUID()}@example.test`;
    const { user } = await auth.api.createUser({ body: { email, password: PASSWORD, name: "No Role" } });
    const row = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(row.role).toBe("staff");
  });
});
