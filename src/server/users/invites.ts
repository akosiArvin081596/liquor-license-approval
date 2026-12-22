import { createHash, randomBytes } from "node:crypto";

import type { Prisma } from "../../generated/prisma/client.ts";
import { auth } from "../../lib/auth.ts";

// Single-use set-password links (invites, new links, the first admin). The row is the one
// Better Auth's own reset-password flow reads: identifier "reset-password:<token>", value
// the user id. POST /api/auth/reset-password checks its expiry, consumes it once and
// creates the credential account. The app sends no email: an admin passes the link on.

export const SET_PASSWORD_LINK_TTL_MS = 24 * 60 * 60 * 1000;
const IDENTIFIER_PREFIX = "reset-password:";
const MAX_TOKEN_LENGTH = 200;

/**
 * The identifier as stored with `verification.storeIdentifier: "hashed"` in auth.ts:
 * SHA-256, base64url without padding, as Better Auth's own key hasher. The invite tests
 * run Better Auth's reset endpoint against these rows, so a mismatch fails CI.
 */
function storedIdentifier(token: string): string {
  return createHash("sha256").update(`${IDENTIFIER_PREFIX}${token}`).digest("base64url");
}

export async function newId(model: "user" | "verification"): Promise<string> {
  const id = (await auth.$context).generateId({ model });
  if (!id) throw new Error("Better Auth did not generate an id");
  return id;
}

function setPasswordUrl(token: string): string {
  const base = process.env.BETTER_AUTH_URL;
  if (!base) throw new Error("BETTER_AUTH_URL is not set");
  // The token rides in the fragment, which browsers never send to a server, so it stays
  // out of access logs and Referer headers.
  return new URL(`/sign-in/set-password#token=${token}`, base).href;
}

/**
 * Voids every outstanding link for a user. Hashed identifiers can't be matched by prefix,
 * so this clears every verification row for the user, which also ends any half-finished
 * two-factor sign-in; callers sign the user out anyway.
 */
export async function revokeSetPasswordLinks(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  await tx.verification.deleteMany({ where: { value: userId } });
}

/** Replaces the user's links with a new one and returns its URL. Never log the result. */
export async function issueSetPasswordLink(tx: Prisma.TransactionClient, userId: string): Promise<string> {
  await revokeSetPasswordLinks(tx, userId);
  const token = randomBytes(32).toString("base64url");
  await tx.verification.create({
    data: {
      id: await newId("verification"),
      identifier: storedIdentifier(token),
      value: userId,
      expiresAt: new Date(Date.now() + SET_PASSWORD_LINK_TTL_MS),
    },
  });
  return setPasswordUrl(token);
}

/** True only for an unused, unexpired link. Used, expired and unknown links look the same. */
export async function isSetPasswordLinkValid(db: Prisma.TransactionClient, token: unknown): Promise<boolean> {
  if (typeof token !== "string" || token.length === 0 || token.length > MAX_TOKEN_LENGTH) return false;
  const row = await db.verification.findFirst({
    where: { identifier: storedIdentifier(token), expiresAt: { gt: new Date() } },
    select: { value: true },
  });
  if (!row) return false;
  return (await db.user.count({ where: { id: row.value } })) === 1;
}
