import { afterAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";

// Needs DATABASE_URL pointing at a migrated test database. Rows written here are
// made up and, by design, cannot be removed.
afterAll(async () => {
  await prisma.$disconnect();
});

describe("AuditLog is append-only", () => {
  it("INSERT works, through writeAudit inside a transaction", async () => {
    const row = await prisma.$transaction((tx) =>
      writeAudit(tx, {
        actorId: null,
        action: "test.insert",
        entityType: "test",
        entityId: "t-1",
        data: { ok: true },
      }),
    );
    expect(row.id).toBeTruthy();
    const found = await prisma.auditLog.findUnique({ where: { id: row.id } });
    expect(found?.action).toBe("test.insert");
  });

  it("UPDATE is rejected by the database", async () => {
    const row = await prisma.auditLog.create({
      data: { action: "test.update", entityType: "test", entityId: "t-2" },
    });
    await expect(
      prisma.auditLog.update({ where: { id: row.id }, data: { action: "tampered" } }),
    ).rejects.toThrow(/append-only/);
    await expect(
      prisma.$executeRawUnsafe(`UPDATE "AuditLog" SET "action" = 'tampered' WHERE "id" = $1`, row.id),
    ).rejects.toThrow(/append-only/);
    const after = await prisma.auditLog.findUnique({ where: { id: row.id } });
    expect(after?.action).toBe("test.update");
  });

  it("DELETE and TRUNCATE are rejected by the database", async () => {
    const row = await prisma.auditLog.create({
      data: { action: "test.delete", entityType: "test", entityId: "t-3" },
    });
    await expect(prisma.auditLog.delete({ where: { id: row.id } })).rejects.toThrow(/append-only/);
    await expect(prisma.auditLog.deleteMany({})).rejects.toThrow(/append-only/);
    await expect(prisma.$executeRawUnsafe(`TRUNCATE "AuditLog"`)).rejects.toThrow(/append-only/);
    expect(await prisma.auditLog.findUnique({ where: { id: row.id } })).not.toBeNull();
  });

  it("a write that fails after writeAudit leaves no audit row", async () => {
    const entityId = `t-rollback-${Date.now()}`;
    await expect(
      prisma.$transaction(async (tx) => {
        await writeAudit(tx, { actorId: null, action: "test.rollback", entityType: "test", entityId });
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(await prisma.auditLog.count({ where: { entityId } })).toBe(0);
  });
});
