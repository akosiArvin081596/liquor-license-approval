import { notFound, redirect } from "next/navigation";

import { AuthzError, requireRole, requireUser, type AuthedUser } from "./authz.ts";
import type { Role } from "./domain.ts";

// Guards for server pages and layouts: a refusal becomes a redirect or a 404
// instead of an error page. Server Actions and Route Handlers use authz.ts directly.

function routeRefusal(error: unknown): never {
  if (error instanceof AuthzError) {
    if (error.code === "unauthenticated") redirect("/sign-in");
    if (error.code === "needs_2fa") redirect("/two-factor/setup");
    notFound();
  }
  throw error;
}

export async function requirePageUser(): Promise<AuthedUser> {
  try {
    return await requireUser();
  } catch (error) {
    routeRefusal(error);
  }
}

export async function requirePageRole(...allowed: Role[]): Promise<AuthedUser> {
  try {
    return await requireRole(...allowed);
  } catch (error) {
    routeRefusal(error);
  }
}
