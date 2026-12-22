import { randomUUID } from "node:crypto";

import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";

// Test-only helpers for the lead queries. All rows are made up.

class Rollback extends Error {}

/**
 * Runs `fn` in a transaction that is always rolled back: a sentinel error ends a passing run,
 * and a failing assertion rolls back on its own way out. Nothing a test writes is committed.
 */
export async function withRollback(fn: (tx: Prisma.TransactionClient) => Promise<void>): Promise<void> {
  try {
    await prisma.$transaction(
      async (tx) => {
        await fn(tx);
        throw new Rollback();
      },
      { timeout: 30_000 },
    );
  } catch (error) {
    if (!(error instanceof Rollback)) throw error;
  }
}

/** A made-up key and a token for names, unique per call, under the file's prefix. */
export function madeUpKeys(prefix: string) {
  const id = randomUUID();
  return { key: `${prefix}-${id}`, token: `${prefix}x${id.slice(0, 8)}` };
}

/** Backstop for afterAll: remove any row a file made, in case one was ever committed. */
export async function deleteByPrefix(prefix: string): Promise<void> {
  await prisma.license.deleteMany({ where: { licenseId: { startsWith: prefix } } });
  await prisma.pendingApplication.deleteMany({ where: { applicationId: { startsWith: prefix } } });
  await prisma.importRun.deleteMany({ where: { error: { startsWith: prefix } } });
}

/** A UTC-midnight date, as Prisma reads `@db.Date`. */
export function day(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}
