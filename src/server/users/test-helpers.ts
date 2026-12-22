import { randomUUID } from "node:crypto";

import { auth } from "../../lib/auth.ts";
import { prisma } from "../../lib/db.ts";
import { secretFromTotpUri, totp } from "../../../test/totp.ts";

// Shared by the T1 Vitest files only. Every user here is made up (@example.test).
export const PASSWORD = "test-only-Password-1!";
const BASE = "http://localhost:3000/api/auth";

export function post(path: string, body: unknown, cookie?: string) {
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

export function cookieFrom(res: Response): string {
  return res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
}

/** Merges Set-Cookie values into an existing cookie header (later values win). */
export function withCookies(cookie: string, res: Response): string {
  const jar = new Map(cookie.split("; ").filter(Boolean).map((c) => [c.split("=")[0], c] as const));
  for (const c of res.headers.getSetCookie()) {
    const pair = c.split(";")[0];
    jar.set(pair.split("=")[0], pair);
  }
  return [...jar.values()].filter((c) => !c.endsWith("=")).join("; ");
}

export function newEmail(prefix: string) {
  return `${prefix}-${randomUUID()}@example.test`;
}

export async function createUser(role: "admin" | "staff", prefix: string = role) {
  const email = newEmail(prefix);
  const { user } = await auth.api.createUser({ body: { email, password: PASSWORD, name: `Test ${role}`, role } });
  return { id: user.id, email };
}

export async function signIn(email: string, password = PASSWORD) {
  return post("/sign-in/email", { email, password });
}

/** Enrolls TOTP for a signed-in session and returns the session cookie after verification. */
export async function enroll(cookie: string): Promise<{ cookie: string; secret: string; backupCodes: string[] }> {
  const enabled = await post("/two-factor/enable", { password: PASSWORD }, cookie);
  if (enabled.status !== 200) throw new Error(`enable failed: ${enabled.status}`);
  const { totpURI, backupCodes } = (await enabled.json()) as { totpURI: string; backupCodes: string[] };
  const secret = secretFromTotpUri(totpURI);
  const verified = await post("/two-factor/verify-totp", { code: totp(secret) }, cookie);
  if (verified.status !== 200) throw new Error(`verify failed: ${verified.status}`);
  return { cookie: withCookies(cookie, verified), secret, backupCodes };
}

/** A user of the given role, signed in with TOTP enrolled. */
export async function enrolledUser(role: "admin" | "staff") {
  const user = await createUser(role);
  const res = await signIn(user.email);
  if (res.status !== 200) throw new Error(`sign-in failed: ${res.status}`);
  const enrolled = await enroll(cookieFrom(res));
  return { ...user, ...enrolled };
}

/** Signs in with password and, when asked, the TOTP code; returns the first-step response. */
export async function signInToTwoFactor(email: string) {
  const res = await signIn(email);
  return { res, cookie: cookieFrom(res) };
}

export async function auditRows(entityId: string, action?: string) {
  return prisma.auditLog.findMany({
    where: { entityType: "user", entityId, ...(action ? { action } : {}) },
    orderBy: { createdAt: "asc" },
  });
}

export { totp };
