import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";

import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { PrismaClient } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";

import { linkOutputAllowed } from "./first-admin";

// The first-admin script needs a database with no admin in it, so this file makes two
// throwaway databases, migrates them, runs the real script against them and drops them
// after. The admins are made up.
//
// The script runs as a login role with staging's app-role grants (D1, review L4): SELECT,
// INSERT, UPDATE and DELETE on the app tables, only SELECT and INSERT on "AuditLog", no
// DDL. The test reads and stages data as the database owner.

const suffix = randomBytes(4).toString("hex");
const dbs = { fresh: `llapp_t1_first_admin_${suffix}`, gap: `llapp_t1_first_admin_gap_${suffix}` };
const APP_ROLE = `llapp_t1_app_${suffix}`;
const APP_PASSWORD = "t1-test-only-app-role";

function urlFor(name: string, role?: { user: string; password: string }) {
  const url = new URL(process.env.DATABASE_URL ?? "");
  url.pathname = `/${name}`;
  if (role) {
    url.username = role.user;
    url.password = role.password;
  }
  return url.toString();
}
const urls = { fresh: urlFor(dbs.fresh), gap: urlFor(dbs.gap) };
const appUrls = {
  fresh: urlFor(dbs.fresh, { user: APP_ROLE, password: APP_PASSWORD }),
  gap: urlFor(dbs.gap, { user: APP_ROLE, password: APP_PASSWORD }),
};
let db: PrismaClient;
let gapDb: PrismaClient;

const EMAIL = "first-admin@example.test";

async function grantAppRole(owner: PrismaClient, dbName: string) {
  await owner.$executeRawUnsafe(`GRANT CONNECT ON DATABASE "${dbName}" TO "${APP_ROLE}"`);
  await owner.$executeRawUnsafe(`GRANT USAGE ON SCHEMA public TO "${APP_ROLE}"`);
  await owner.$executeRawUnsafe(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO "${APP_ROLE}"`);
  await owner.$executeRawUnsafe(`REVOKE UPDATE, DELETE, TRUNCATE ON "AuditLog" FROM "${APP_ROLE}"`);
}

function run(args: string[] = [], env: Record<string, string> = {}, dbUrl = appUrls.fresh) {
  const result = spawnSync(process.execPath, ["prisma/seed/first-admin.ts", ...args], {
    env: {
      ...process.env,
      DATABASE_URL: dbUrl,
      BETTER_AUTH_URL: "http://localhost:3000",
      FIRST_ADMIN_EMAIL: EMAIL,
      FIRST_ADMIN_NAME: "First Admin",
      ...env,
    },
    encoding: "utf8",
    timeout: 60_000,
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

beforeAll(async () => {
  await prisma.$executeRawUnsafe(`CREATE ROLE "${APP_ROLE}" LOGIN PASSWORD '${APP_PASSWORD}'`);
  for (const [key, name] of Object.entries(dbs) as [keyof typeof dbs, string][]) {
    await prisma.$executeRawUnsafe(`CREATE DATABASE "${name}"`);
    const migrate = spawnSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
      env: { ...process.env, DATABASE_URL: urls[key] },
      encoding: "utf8",
      timeout: 120_000,
    });
    expect(migrate.status, migrate.stderr).toBe(0);
  }
  db = new PrismaClient({ adapter: new PrismaPg({ connectionString: urls.fresh }) });
  gapDb = new PrismaClient({ adapter: new PrismaPg({ connectionString: urls.gap }) });
  await grantAppRole(db, dbs.fresh);
  await grantAppRole(gapDb, dbs.gap);
}, 240_000);

afterAll(async () => {
  await db?.$disconnect();
  await gapDb?.$disconnect();
  for (const name of Object.values(dbs)) {
    await prisma.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  }
  await prisma.$executeRawUnsafe(`DROP ROLE IF EXISTS "${APP_ROLE}"`);
  await prisma.$disconnect();
});

describe("first admin by single-use link (L3)", () => {
  it("refuses to write the link to a terminal", () => {
    expect(linkOutputAllowed({ isTTY: true })).toBe(false);
    expect(linkOutputAllowed({ isTTY: false })).toBe(true);
    expect(linkOutputAllowed({})).toBe(true);
  });

  it("needs no password, and creates the admin, its link and its audit row together", () => {
    const out = run([], { FIRST_ADMIN_PASSWORD: "" });
    expect(out.status, out.stderr).toBe(0);
    const lines = out.stdout.split("\n").filter(Boolean);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^http:\/\/localhost:3000\/sign-in\/set-password#token=[A-Za-z0-9_-]{43}$/);
    expect(out.stderr).not.toContain(lines[0].split("#token=")[1]);
  }, 60_000);

  it("left the admin with no password, one link and one audit row", async () => {
    const admin = await db.user.findUniqueOrThrow({ where: { email: EMAIL }, include: { accounts: true } });
    expect(admin.role).toBe("admin");
    expect(admin.accounts).toHaveLength(0);
    expect(await db.verification.count({ where: { value: admin.id } })).toBe(1);
    const rows = await db.auditLog.findMany({ where: { entityId: admin.id } });
    expect(rows.map((r) => r.action)).toEqual(["user.first_admin_created"]);
    expect(rows[0].actorId).toBeNull();
  });

  it("a plain re-run does nothing and prints no link", async () => {
    const out = run();
    expect(out.status, out.stderr).toBe(0);
    expect(out.stdout).toBe("");
    expect(await db.user.count()).toBe(1);
    expect(await db.auditLog.count()).toBe(1);
  }, 60_000);

  it("a re-run that finds an admin but no first-admin audit row writes only that row", async () => {
    // The state the old script could leave: the user was created, then the audit insert failed.
    const admin = await gapDb.user.create({
      data: { id: "gap-admin", name: "Gap Admin", email: "gap-admin@example.test", role: "admin" },
    });

    const out = run([], { FIRST_ADMIN_EMAIL: "gap-admin@example.test" }, appUrls.gap);
    expect(out.status, out.stderr).toBe(0);
    expect(out.stdout).toBe("");
    const rows = await gapDb.auditLog.findMany();
    expect(rows.map((r) => [r.action, r.entityId, r.actorId])).toEqual([["user.first_admin_created", admin.id, null]]);
    expect(await gapDb.user.count()).toBe(1);
    expect(await gapDb.verification.count()).toBe(0);

    const again = run([], { FIRST_ADMIN_EMAIL: "gap-admin@example.test" }, appUrls.gap);
    expect(again.status, again.stderr).toBe(0);
    expect(await gapDb.auditLog.count()).toBe(1);
  }, 60_000);

  it("--new-link replaces the link while the admin has not set a password", async () => {
    const admin = await db.user.findUniqueOrThrow({ where: { email: EMAIL } });
    const [before] = await db.verification.findMany({ where: { value: admin.id } });

    const out = run(["--new-link"]);
    expect(out.status, out.stderr).toBe(0);
    expect(out.stdout.trim()).toMatch(/\/sign-in\/set-password#token=/);
    const after = await db.verification.findMany({ where: { value: admin.id } });
    expect(after).toHaveLength(1);
    expect(after[0].id).not.toBe(before.id);
    const actions = (await db.auditLog.findMany({ orderBy: { createdAt: "asc" } })).map((r) => r.action);
    expect(actions).toEqual(["user.first_admin_created", "user.set_password_link_issued"]);
  }, 60_000);

  it("--new-link is refused for another email, and once the admin has a password", async () => {
    const wrong = run(["--new-link"], { FIRST_ADMIN_EMAIL: "someone-else@example.test" });
    expect(wrong.status).not.toBe(0);
    expect(wrong.stdout).toBe("");

    const admin = await db.user.findUniqueOrThrow({ where: { email: EMAIL } });
    await db.account.create({
      data: { id: `acct-${admin.id}`, accountId: admin.id, providerId: "credential", userId: admin.id, password: "x" },
    });
    const done = run(["--new-link"]);
    expect(done.status).not.toBe(0);
    expect(done.stdout).toBe("");
  }, 60_000);
});
