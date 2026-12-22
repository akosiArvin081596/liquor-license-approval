import type { Prisma } from "../../generated/prisma/client.ts";

// Kept apart from invites.ts, which imports auth.ts: the auth hooks need this too and
// must not import auth.ts.

/**
 * Voids every outstanding link for a user. Hashed identifiers can't be matched by prefix,
 * so this clears every verification row for the user, which also ends any half-finished
 * two-factor sign-in; callers sign the user out anyway.
 */
export async function revokeSetPasswordLinks(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  await tx.verification.deleteMany({ where: { value: userId } });
}
