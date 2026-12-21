import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Coarse gate only: with no session cookie, send the visitor to sign-in.
 * It never reads the database. Every page, Server Action and Route Handler
 * still checks the session, 2FA and role server-side (src/lib/authz.ts).
 */
export function proxy(request: NextRequest) {
  if (getSessionCookie(request)) return NextResponse.next();
  const signIn = new URL("/sign-in", request.url);
  const { pathname, search } = request.nextUrl;
  if (pathname !== "/") signIn.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(signIn);
}

export const config = {
  matcher: ["/((?!api/auth|sign-in|two-factor|_next/static|_next/image|favicon.ico|robots.txt).*)"],
};
