import type { Prisma } from "../generated/prisma/client.ts";

export type AuditEntry = {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  data?: Prisma.InputJsonValue;
};

/**
 * Append one audit row. Call it with the transaction client of the write it
 * describes, so the audit row and the change commit or roll back together.
 * The table is append-only: a DB trigger rejects UPDATE, DELETE and TRUNCATE.
 */
export function writeAudit(tx: Prisma.TransactionClient, entry: AuditEntry) {
  return tx.auditLog.create({
    data: {
      actorId: entry.actorId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      data: entry.data,
    },
  });
}
