import { isRole, WRITER_ROLES, type Role } from "./domain.ts";
import { getSession } from "./session.ts";

// Server-side guards. Every Server Action, Route Handler and protected page
// calls one of these; src/proxy.ts is only a coarse cookie check.

export class AuthzError extends Error {
  constructor(
    readonly status: 401 | 403,
    message: string,
  ) {
    super(message);
    this.name = "AuthzError";
  }
}

type SessionUser = {
  id: string;
  role?: string | null;
  twoFactorEnabled?: boolean | null;
  banned?: boolean | null;
};
type SessionLike = { user: SessionUser } | null | undefined;

export type AuthedUser = SessionUser & { role: Role };
export type AuthState = "anonymous" | "needs_2fa" | "ok";

/** For routing only: anonymous → sign-in, needs_2fa → enrollment, ok → app. */
export function getAuthState(session: SessionLike): AuthState {
  if (!session?.user) return "anonymous";
  if (session.user.twoFactorEnabled !== true) return "needs_2fa";
  return "ok";
}

function assertUser(session: SessionLike): AuthedUser {
  if (!session?.user) throw new AuthzError(401, "Sign in required");
  const { user } = session;
  if (user.banned) throw new AuthzError(403, "Account disabled");
  // TOTP is required for everyone before any app access.
  if (user.twoFactorEnabled !== true) throw new AuthzError(403, "Two-factor enrollment required");
  if (!isRole(user.role)) throw new AuthzError(403, "No valid role");
  return { ...user, role: user.role };
}

export async function requireUser(): Promise<AuthedUser> {
  return assertUser(await getSession());
}

export async function requireRole(...allowed: Role[]): Promise<AuthedUser> {
  const user = await requireUser();
  if (!allowed.includes(user.role)) throw new AuthzError(403, "Not allowed for this role");
  return user;
}

/** Any role that may change records (counsel is read-only). */
export async function requireWriter(): Promise<AuthedUser> {
  return requireRole(...WRITER_ROLES);
}
