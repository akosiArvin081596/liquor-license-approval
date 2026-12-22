import { headers } from "next/headers";

import { auth } from "./auth.ts";

/** The current request's Better Auth session, or null. Server-side only. */
export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}
